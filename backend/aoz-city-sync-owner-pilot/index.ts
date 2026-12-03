const origin = Deno.env.get('AOZ_CITY_SYNC_ORIGIN') || 'https://c1365imperatorlsk.github.io';
const maxBodyBytes = 65536;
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
const isDetailDate = (value: unknown): value is string => isDate(value) &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && new Date(value).toISOString() === value;
const isDecimal = (value: unknown): value is string => typeof value === 'string' &&
  /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/.test(value);

// These field limits match the current City Profile and Details editors. The edge tests exercise both catalogs.
const buildingLimits: Record<string, number> = {
  main: 41, wall: 41, factory: 41, camp: 41, embassy: 41, garage: 41, depot: 41, hospital: 41,
  training: 30, academy: 30, recon: 35, steel: 30, mineral: 30, medic: 30, workshop: 41,
  dispatch: 41, house: 30, farm: 30, oil: 30, core: 1
};
const buildingKeys = Object.keys(buildingLimits);
const statIdsByUnit = {
  split: 'march.count march.capacity hospital.capacity',
  integer: 'march.crossServerCapacity biochemical.gatherCapacity biochemical.trainingCapacity biochemical.marchCapacity biochemical.capacity',
  percent: `march.speed training.speed
    troop.melee.attack troop.melee.defense troop.melee.hp troop.mid.attack troop.mid.defense troop.mid.hp
    troop.long.attack troop.long.defense troop.long.hp
    damage.long.increase damage.mid.increase damage.melee.increase
    damage.long.receivedReduction damage.mid.receivedReduction damage.melee.receivedReduction
    biochemical.trainingSpeed biochemical.gatherSpeed biochemical.attack biochemical.hp biochemical.defense
    crossServer.melee.attack crossServer.melee.defense crossServer.melee.hp crossServer.mid.attack crossServer.mid.defense
    crossServer.mid.hp crossServer.long.attack crossServer.long.defense crossServer.long.hp
    crossServer.biochemical.attack crossServer.biochemical.defense crossServer.biochemical.hp
    troop.melee.attackAgainst troop.mid.attackAgainst troop.long.attackAgainst biochemical.attackAgainst
    troop.melee.defenseAgainst troop.mid.defenseAgainst troop.long.defenseAgainst biochemical.defenseAgainst
    troop.melee.enemyAttackReduction troop.mid.enemyAttackReduction troop.long.enemyAttackReduction biochemical.enemyAttackReduction
    troop.melee.enemyDefenseReduction troop.mid.enemyDefenseReduction troop.long.enemyDefenseReduction biochemical.enemyDefenseReduction
    damage.titan.receivedReduction damage.aircraft.receivedReduction damage.titan.increase
    gathering.food gathering.oil gathering.steel gathering.mineral gathering.gold
    construction.speed research.speed march.load march.zombieSpeed hospital.healingSpeed`,
  ratio: `troop.block troop.jamResistance troop.ignitionResistance
    steadfastness.increase steadfastness.receivedReduction steadfastness.titanReduction
    tenacity.increase tenacity.receivedReduction tenacity.titanReduction`,
  hourly: 'production.oil production.steel production.mineral production.food',
  interval: 'mobility.recovery'
};
const statUnits = new Map(Object.entries(statIdsByUnit).flatMap(([unit, ids]) =>
  ids.split(/\s+/).map(id => [id, unit] as const)));

function validStat(id: string, stat: unknown) {
  if (!isRecord(stat) || stat.unit !== statUnits.get(id)) return false;
  switch (stat.unit) {
    case 'percent':
      return exactKeys(stat, ['unit', 'value']) && isDecimal(stat.value);
    case 'integer':
      return exactKeys(stat, ['unit', 'value']) && isDecimal(stat.value) && !stat.value.includes('.');
    case 'ratio':
      return exactKeys(stat, ['unit', 'value', 'percent']) && isDecimal(stat.value) && isDecimal(stat.percent);
    case 'interval':
      return exactKeys(stat, ['unit', 'value', 'seconds']) && isDecimal(stat.value) &&
        typeof stat.seconds === 'string' && /^[1-9]\d{0,8}$/.test(stat.seconds);
    case 'split':
    case 'hourly': {
      const keys = Object.keys(stat).filter(key => key !== 'unit');
      return keys.length > 0 && keys.every(key => {
        const value = stat[key];
        return (key === 'base' || key === 'bonus') && isDecimal(value) &&
          (key !== 'base' || !value.startsWith('-')) && (stat.unit !== 'split' || !value.includes('.'));
      });
    }
    default:
      return false;
  }
}

function validDetails(systems: unknown) {
  if (!isRecord(systems) || !exactKeys(systems, ['details'])) return false;
  const details = systems.details;
  if (!isRecord(details) || !exactKeys(details, ['schema', 'stats', 'updatedAt']) || details.schema !== 1 ||
      !isDetailDate(details.updatedAt) || !isRecord(details.stats)) return false;
  const stats = Object.entries(details.stats);
  return stats.length > 0 && stats.length <= statUnits.size && stats.every(([id, stat]) => validStat(id, stat));
}

function validLevel(key: string, level: unknown) {
  if (Object.hasOwn(buildingLimits, key)) {
    return level === null || (boundedInteger(level, key === 'main' ? 1 : 0, buildingLimits[key]) &&
      (key !== 'workshop' || level === 0 || level >= 13));
  }
  // Retained legacy building values follow the local export format.
  return /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key) && key !== 'constructor' && key !== 'prototype' &&
    (level === null || boundedInteger(level, 0, 999));
}

function validCity(data: unknown): data is Record<string, unknown> {
  if (!isRecord(data)) return false;
  const hasSystems = Object.hasOwn(data, 'systems');
  const {levels, target, stock, systems} = data;
  const keys = hasSystems ? ['levels', 'target', 'stock', 'systems'] : ['levels', 'target', 'stock'];
  return exactKeys(data, keys) && isRecord(levels) && boundedInteger(target, 1, buildingLimits.main) &&
    (typeof levels.main !== 'number' || target >= levels.main) &&
    Object.keys(levels).length <= buildingKeys.length + 64 && buildingKeys.every(key => Object.hasOwn(levels, key)) &&
    Object.entries(levels).every(([key, level]) => validLevel(key, level)) &&
    Array.isArray(stock) && stock.length === 6 && stock.every(value => typeof value === 'string' && /^\d{0,15}$/.test(value)) &&
    (!hasSystems || validDetails(systems));
}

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
    isUuid(profile.revision) && isDate(profile.updatedAt) && (profile.data === null || validCity(profile.data)));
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
  const {action, group, initData, expectedRevision, mutationId, data} = body;
  if (action !== 'identify' && action !== 'read' && action !== 'write' && action !== 'delete') {
    return reply({ok: false, error: 'invalid'}, 400);
  }
  if (action !== 'identify' && group !== 'global' && group !== 'china') return reply({ok: false, error: 'invalid'}, 400);
  const isMutation = action === 'write' || action === 'delete';
  const keys = ['action', 'initData'];
  if (action !== 'identify') keys.push('group');
  if (isMutation) keys.push('expectedRevision', 'mutationId');
  if (action === 'write') keys.push('data');
  if (!exactKeys(body, keys)) return reply({ok: false, error: 'invalid'}, 400);

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!token) return reply({ok: false, error: 'unavailable'}, 503);

  try {
    const accountId = await telegramAccount(initData, token);
    if (!accountId) return reply({ok: false, error: 'telegram_auth'}, 401);
    if (new URLSearchParams(initData as string).get('start_param') !== 'citypilot') {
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
      if (Deno.env.get('AOZ_CITY_SYNC_READ_ONLY') === 'true') return reply({ok: false, error: 'unavailable'}, 503);
    }
    if (action === 'write' && !validCity(data)) return reply({ok: false, error: 'invalid'}, 400);

    const result = await fetch(`${base}/rest/v1/rpc/aoz_city_sync_profile`, {
      method: 'POST',
      headers: {apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({p_owner: accountId, p_group: group, p_action: action,
        p_expected_revision: expectedRevision ?? null, p_mutation_id: mutationId ?? null, p_data: data ?? null}),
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
