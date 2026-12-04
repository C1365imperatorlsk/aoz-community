import { HubSyncState } from "./sync-state.js";

const origin = Deno.env.get('AOZ_HUB_SYNC_ORIGIN') || 'https://c1365imperatorlsk.github.io';
const maxBodyBytes = 430000;
const maxInitDataLength = 12000;
const maxAuthAgeSeconds = 1800;
const encoder = new TextEncoder();
const hmac = {name: 'HMAC', hash: 'SHA-256'};
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '600',
  'Cache-Control': 'no-store',
  Vary: 'Origin'
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const boundedInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const isUuid = (value: unknown): value is string => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));
async function telegramAccount(raw: unknown, token: string) {
  if (typeof raw !== 'string' || !raw || raw.length > maxInitDataLength) return null;
  const params = new URLSearchParams(raw);
  const values = new Map<string, string>();
  for (const [key, value] of params) {
    if (values.has(key) || !/^[a-z_][a-z_0-9]*$/.test(key) || /[\r\n]/.test(value)) return null;
    values.set(key, value);
  }
  const hash = values.get('hash');
  const authDate = values.get('auth_date');
  if (!hash || !/^[a-f0-9]{64}$/.test(hash) || !authDate || !/^\d{1,12}$/.test(authDate)) return null;
  const age = Math.floor(Date.now() / 1000) - Number(authDate);
  if (age < -60 || age > maxAuthAgeSeconds) return null;

  values.delete('hash');
  const check = [...values.keys()].sort().map(key => `${key}=${values.get(key)}`).join('\n');
  const master = await crypto.subtle.importKey('raw', encoder.encode('WebAppData'), hmac, false, ['sign']);
  const secret = await crypto.subtle.sign('HMAC', master, encoder.encode(token));
  const key = await crypto.subtle.importKey('raw', secret, hmac, false, ['verify']);
  const proof = Uint8Array.from(hash.match(/../g)!, byte => parseInt(byte, 16));
  if (!await crypto.subtle.verify('HMAC', key, proof, encoder.encode(check))) return null;

  try {
    const user: unknown = JSON.parse(values.get('user') ?? 'null');
    return isRecord(user) && boundedInteger(user.id, 1, Number.MAX_SAFE_INTEGER) ? String(user.id) : null;
  } catch {
    return null;
  }
}

function reply(body: object, status = 200) {
  return Response.json(body, {status, headers: cors});
}

async function readRequest(request: Request): Promise<{value: unknown} | {error: 'invalid' | 'too_large'}> {
  if (Number(request.headers.get('content-length')) > maxBodyBytes) return {error: 'too_large'};
  const reader = request.body?.getReader();
  if (!reader) return {error: 'invalid'};
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let total = 0;
  let text = '';
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBodyBytes) {
        await reader.cancel().catch(() => {});
        return {error: 'too_large'};
      }
      text += decoder.decode(value, {stream: true});
    }
    return {value: JSON.parse(text + decoder.decode())};
  } catch {
    return {error: 'invalid'};
  } finally {
    reader.releaseLock();
  }
}

function validStoredProfile(profile: unknown) {
  return profile === null || (isRecord(profile) && exactKeys(profile, ['data', 'revision', 'updatedAt']) &&
    isUuid(profile.revision) && isDate(profile.updatedAt) &&
    (profile.data === null || HubSyncState.validate(profile.data) !== null));
}

Deno.serve(async (request: Request) => {
  if (request.headers.get('origin') !== origin) return reply({ok: false, error: 'forbidden'}, 403);
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (request.method !== 'POST') return reply({ok: false, error: 'forbidden'}, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply({ok: false, error: 'invalid'}, 400);
  }

  const parsed = await readRequest(request);
  if ('error' in parsed) return reply({ok: false, error: parsed.error}, parsed.error === 'too_large' ? 413 : 400);
  const body = parsed.value;
  if (!isRecord(body)) return reply({ok: false, error: 'invalid'}, 400);
  const {action, initData, expectedRevision, mutationId, data} = body;
  if (action !== 'identify' && action !== 'read' && action !== 'write' && action !== 'delete') {
    return reply({ok: false, error: 'invalid'}, 400);
  }
  const isMutation = action === 'write' || action === 'delete';
  const keys = ['action', 'initData'];
  if (isMutation) keys.push('expectedRevision', 'mutationId');
  if (action === 'write') keys.push('data');
  if (!exactKeys(body, keys)) return reply({ok: false, error: 'invalid'}, 400);

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!token) return reply({ok: false, error: 'unavailable'}, 503);

  try {
    const accountId = await telegramAccount(initData, token);
    if (!accountId) return reply({ok: false, error: 'telegram_auth'}, 401);
    if (new URLSearchParams(initData as string).get('start_param') !== 'hubsync') {
      return reply({ok: false, error: 'forbidden'}, 403);
    }

    const base = Deno.env.get('SUPABASE_URL');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!base || !service) return reply({ok: false, error: 'unavailable'}, 503);

    // This separate pilot endpoint only reads eligibility for the already verified,
    // active singleton owner. It never takes an owner ID from the request body.
    const ownerUrl = new URL('/rest/v1/aoz_notification_owner', base);
    ownerUrl.search = new URLSearchParams({
      select: 'singleton', singleton: 'eq.true', admin_enabled: 'eq.true', telegram_id: 'eq.' + accountId
    }).toString();
    const checked = await fetch(ownerUrl.toString(), {
      method: 'GET', headers: {apikey: service, Authorization: `Bearer ${service}`},
      signal: AbortSignal.timeout(4000)
    });
    if (!checked.ok) return reply({ok: false, error: 'unavailable'}, 503);
    const owners: unknown = await checked.json();
    if (!Array.isArray(owners) || owners.length !== 1 || owners[0]?.singleton !== true) {
      return reply({ok: false, error: 'forbidden'}, 403);
    }
    if (action === 'identify') return reply({ok: true, accountId});
    if (isMutation) {
      if ((expectedRevision !== null && !isUuid(expectedRevision)) || !isUuid(mutationId)) {
        return reply({ok: false, error: 'invalid'}, 400);
      }
      if (Deno.env.get('AOZ_HUB_SYNC_READ_ONLY') === 'true') return reply({ok: false, error: 'unavailable'}, 503);
    }
    // Validation canonicalizes the payload, including removing local-only
    // editor drafts and recent navigation before calling the database.
    const cleanData = action === 'write' ? HubSyncState.validate(data) : null;
    if (action === 'write' && !cleanData) return reply({ok: false, error: 'invalid'}, 400);

    const result = await fetch(`${base}/rest/v1/rpc/aoz_hub_sync_settings`, {
      method: 'POST',
      headers: {apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({p_owner: accountId, p_action: action,
        p_expected_revision: expectedRevision ?? null, p_mutation_id: mutationId ?? null, p_data: cleanData}),
      signal: AbortSignal.timeout(7000)
    });
    if (!result.ok) return reply({ok: false, error: 'unavailable'}, 503);
    const response: unknown = await result.json();
    if (isRecord(response) && validStoredProfile(response.profile)) {
      const {profile} = response;
      if (response.ok === true) return reply({ok: true, accountId, profile});
      if (response.ok === false && response.error === 'conflict') return reply({ok: false, error: 'conflict', accountId, profile}, 409);
    }
    return reply({ok: false, error: 'unavailable'}, 503);
  } catch {
    return reply({ok: false, error: 'unavailable'}, 503);
  }
});
