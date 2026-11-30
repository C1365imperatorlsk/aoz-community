-- Extend existing translation queue; interface language is not evidence of the text language.
BEGIN;
DO $locale$
DECLARE
 sig regprocedure;
 def text;
 old_fragment constant text := 'v_from := board09_translation.language(v_source->>''source_lang'');';
BEGIN
 FOREACH sig IN ARRAY ARRAY[
  'public.aoz_board_v09_translation_get(bigint,uuid,text,boolean)'::regprocedure,
  'public.aoz_board_v09_translation_cached(bigint,uuid[],text)'::regprocedure,
  'public.aoz_board_v09_translation_claim()'::regprocedure
 ] LOOP
  def:=pg_get_functiondef(sig);
  IF (length(def)-length(replace(def,old_fragment,'')))/length(old_fragment)<>1 THEN
   RAISE EXCEPTION 'Unexpected source language implementation: %',sig;
  END IF;
  EXECUTE replace(def,old_fragment,'v_from := NULL;');
 END LOOP;
END
$locale$;

CREATE TABLE board09_translation.cloudflare_daily_budget (
 usage_day date PRIMARY KEY,
 reserved_neurons integer NOT NULL CHECK (reserved_neurons BETWEEN 0 AND 9500)
);
ALTER TABLE board09_translation.cloudflare_daily_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09_translation.cloudflare_daily_budget FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE ON board09_translation.cloudflare_daily_budget TO service_role;

-- Conservative per-attempt reservation. No refund for failures, timeouts or retries.
-- Cloudflare's free plan is the independent account-wide hard stop.
CREATE FUNCTION public.aoz_board_v09_translation_cloudflare_claim()
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $fn$
DECLARE
 v_day date := (now() at time zone 'UTC')::date;
 v_enabled boolean;
 v_reserved integer;
 v_claim jsonb;
 v_cost integer;
BEGIN
 SELECT enabled INTO v_enabled FROM board09_translation.settings WHERE singleton FOR UPDATE;
 IF v_enabled IS DISTINCT FROM true THEN RETURN jsonb_build_object('state','disabled'); END IF;
 SELECT reserved_neurons INTO v_reserved FROM board09_translation.cloudflare_daily_budget WHERE usage_day=v_day;
 v_reserved:=coalesce(v_reserved,0);
 -- Maximum reservation for the allowed 100+1500-character redacted input.
 IF v_reserved+200>9500 THEN RETURN jsonb_build_object('state','quota'); END IF;
 v_claim:=public.aoz_board_v09_translation_claim();
 IF v_claim->>'state' IS DISTINCT FROM 'claimed' THEN RETURN v_claim; END IF;
 -- Budget the JSON UTF-8 bytes as input tokens, plus generous prompt/template overhead,
 -- and all 2048 possible completion tokens. Rates 9091 / 27273 neurons per million tokens.
 v_cost:=greatest(75,ceil(((octet_length(jsonb_build_object('title',v_claim->>'title','description',v_claim->>'description')::text)+1024)*9091::numeric + 2048*27273::numeric)/1000000)::integer+10);
 IF v_cost>200 THEN RAISE EXCEPTION 'Cloudflare reservation estimate exceeds maximum'; END IF;
 INSERT INTO board09_translation.cloudflare_daily_budget AS b(usage_day,reserved_neurons)
 VALUES(v_day,v_cost) ON CONFLICT(usage_day) DO UPDATE SET reserved_neurons=b.reserved_neurons+excluded.reserved_neurons;
 RETURN v_claim;
END
$fn$;
REVOKE ALL ON FUNCTION public.aoz_board_v09_translation_cloudflare_claim() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09_translation_cloudflare_claim() TO service_role;
COMMIT;
