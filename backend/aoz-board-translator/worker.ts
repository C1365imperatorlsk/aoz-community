import { createTranslationProvider, type Fetch, type ReadEnv, type TranslationInput } from "./providers.ts";

type Claim = {
  state: string;
  id?: string;
  lease?: string;
  from?: TranslationInput["from"];
  to?: TranslationInput["to"];
  title?: string;
  description?: string;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const secretFormat = /^[0-9a-f]{64}$/i;
const responseHeaders = { "content-type": "application/json", "cache-control": "no-store" };

function reply(status: number, value: object): Response {
  return new Response(JSON.stringify(value), { status, headers: responseHeaders });
}

function authorized(expected: string, supplied: string): boolean {
  if (!secretFormat.test(supplied)) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  return diff === 0;
}

export function createTranslationWorker(env: ReadEnv, fetcher: Fetch = fetch): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "POST") return reply(405, { ok: false, error: "method" });
    const workerSecret = env("AOZ_BOARD_TRANSLATION_WORKER_SECRET")?.trim() ?? "";
    const serviceRole = env("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    const manualAuthorized = secretFormat.test(workerSecret) && authorized(workerSecret, request.headers.get("x-aoz-board-worker-secret") ?? "");
    let internalAuthorized = false;
    const suppliedProof = request.headers.get("x-aoz-board-internal-proof") ?? "";
    if (serviceRole && secretFormat.test(suppliedProof)) {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey("raw", encoder.encode(serviceRole), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
      const digest = await crypto.subtle.sign("HMAC", key, encoder.encode("aoz-board-translator/internal/v1"));
      const expected = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,"0")).join("");
      internalAuthorized = authorized(expected, suppliedProof);
    }
    if (!manualAuthorized && !internalAuthorized) return reply(403, { ok: false, error: "forbidden" });

    const provider = createTranslationProvider(env, fetcher);
    if (!provider) return reply(200, { ok: true, state: "disabled", processed: 0, translated: 0 });

    const supabaseUrl = env("SUPABASE_URL")?.replace(/\/$/, "");
    if (!serviceRole || !supabaseUrl) return reply(503, { ok: false, error: "configuration" });

    async function rpc<T>(action: "claim" | "cloudflare_claim" | "complete", body: object): Promise<T> {
      const result = await fetcher(`${supabaseUrl}/rest/v1/rpc/aoz_board_v09_translation_${action}`, {
        method: "POST",
        headers: { apikey: serviceRole!, Authorization: `Bearer ${serviceRole}`, "Content-Type": "application/json" },
        body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(5_000),
      });
      if (!result.ok) throw new Error("translation worker storage");
      return await result.json() as T;
    }

    let processed = 0;
    let translated = 0;
    try {
      // Claim immediately before each request so a disabled worker cannot pre-reserve a batch.
      for (; processed < 3; processed++) {
        const claim = await rpc<Claim>(env("AOZ_BOARD_TRANSLATION_PROVIDER") === "cloudflare" ? "cloudflare_claim" : "claim", {});
        if (claim.state !== "claimed") return reply(200, { ok: true, state: claim.state, processed, translated });
        if (!claim.id || !uuid.test(claim.id) || !claim.lease || !uuid.test(claim.lease)) throw new Error("invalid lease");

        const result = claim.title === undefined || claim.description === undefined || claim.to === undefined
          ? { outcome: "failed" } as const
          : await provider({ title: claim.title, description: claim.description, from: claim.from, to: claim.to });
        const completion = {
          p_id: claim.id, p_lease: claim.lease, p_outcome: result.outcome,
          p_title: result.outcome === "ready" ? result.title : null,
          p_description: result.outcome === "ready" ? result.description : null,
          p_retry_seconds: result.outcome === "rate_limited" ? result.retrySeconds : 60,
        };
        if (await rpc<boolean>("complete", completion) !== true) throw new Error("lost lease");
        if (result.outcome === "ready") translated++;
        if (result.outcome !== "ready") {
          return reply(200, { ok: true, state: result.outcome, processed: processed + 1, translated });
        }
      }
      return reply(200, { ok: true, state: "batch_complete", processed, translated });
    } catch {
      // Never emit upstream bodies, source text, secrets or identifiable metadata to logs or callers.
      return reply(503, { ok: false, error: "worker_unavailable", processed, translated });
    }
  };
}
