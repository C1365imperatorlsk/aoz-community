const azureEndpoint = "https://api.cognitive.microsofttranslator.com/translate";
const languageCodes = {
  ru: "ru", en: "en", es: "es", vi: "vi", ar: "ar", zh: "zh-Hant", hr: "hr", it: "it",
} as const;

type Language = keyof typeof languageCodes;
type ReadEnv = (name: string) => string | undefined;
type Fetch = typeof fetch;
type Claim = {
  state: string;
  id?: string;
  lease?: string;
  from?: Language | null;
  to?: Language;
  title?: string;
  description?: string;
};
type AzureItem = { translations?: { text?: unknown; to?: unknown }[] };
type TranslationResult =
  | { outcome: "ready"; title: string; description: string }
  | { outcome: "rate_limited"; retrySeconds: number }
  | { outcome: "failed" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const secretFormat = /^[0-9a-f]{64}$/;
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

function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && Object.hasOwn(languageCodes, value);
}

function retrySeconds(header: string | null): number {
  if (!header) return 60;
  const seconds = /^[0-9]+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isFinite(seconds) ? Math.max(60, Math.min(3600, seconds)) : 60;
}

async function translate(claim: Claim, key: string, region: string | undefined, fetcher: Fetch): Promise<TranslationResult> {
  const { title, description, from, to } = claim;
  if (!isLanguage(to) || (from != null && !isLanguage(from))
      || typeof title !== "string" || !title.trim() || title.length > 160
      || typeof description !== "string" || description.length > 3000) {
    return { outcome: "failed" };
  }
  const url = new URL(azureEndpoint);
  url.searchParams.set("api-version", "3.0");
  url.searchParams.set("textType", "plain");
  url.searchParams.set("to", languageCodes[to]);
  if (from) url.searchParams.set("from", languageCodes[from]);

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Ocp-Apim-Subscription-Key": key,
  };
  if (region) headers["Ocp-Apim-Subscription-Region"] = region;
  const text = description ? [title, description] : [title];
  try {
    const response = await fetcher(url, {
      method: "POST", headers, body: JSON.stringify(text.map((Text) => ({ Text }))),
      redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 429) {
      return { outcome: "rate_limited", retrySeconds: retrySeconds(response.headers.get("Retry-After")) };
    }
    if (!response.ok) return { outcome: "failed" };

    const body = await response.json() as AzureItem[];
    if (!Array.isArray(body) || body.length !== text.length) return { outcome: "failed" };
    const values = body.map((item) => {
      const row = Array.isArray(item?.translations) && item.translations.length === 1 ? item.translations[0] : null;
      const target = typeof row?.to === "string" ? row.to.toLowerCase() : null;
      return target === languageCodes[to].toLowerCase() && typeof row?.text === "string" ? row.text.trim() : null;
    });
    if (values.some((value) => value === null) || !values[0] || values[0].length > 1000
        || (values[1] && values[1].length > 10000)) return { outcome: "failed" };
    return { outcome: "ready", title: values[0], description: values[1] ?? "" };
  } catch {
    // Lost or malformed replies have unknown billing outcomes. Do not retry them.
    return { outcome: "failed" };
  }
}

export function createTranslationWorker(env: ReadEnv, fetcher: Fetch = fetch): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "POST") return reply(405, { ok: false, error: "method" });
    const workerSecret = env("AOZ_BOARD_TRANSLATION_WORKER_SECRET") ?? "";
    if (!secretFormat.test(workerSecret) || !authorized(workerSecret, request.headers.get("x-aoz-board-worker-secret") ?? "")) {
      return reply(403, { ok: false, error: "forbidden" });
    }

    const key = env("AZURE_TRANSLATOR_KEY")?.trim();
    const region = env("AZURE_TRANSLATOR_REGION")?.trim();
    const serviceRole = env("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    const supabaseUrl = env("SUPABASE_URL")?.replace(/\/$/, "");
    if (!key || !serviceRole || !supabaseUrl || (region && !/^[a-z0-9-]+$/i.test(region))
        || env("AOZ_BOARD_TRANSLATION_F0_CONFIRMED") !== "true") {
      return reply(503, { ok: false, error: "configuration" });
    }

    async function rpc<T>(action: "claim" | "complete", body: object): Promise<T> {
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
        const claim = await rpc<Claim>("claim", {});
        if (claim.state !== "claimed") return reply(200, { ok: true, state: claim.state, processed, translated });
        if (!claim.id || !uuid.test(claim.id) || !claim.lease || !uuid.test(claim.lease)) throw new Error("invalid lease");

        const result = await translate(claim, key, region, fetcher);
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
