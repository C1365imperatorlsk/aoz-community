-- Apply before enabling build_version in the client. The legacy RPC is unchanged.
BEGIN;

CREATE TABLE public.aoz_usage_build_daily (
  day date NOT NULL,
  build_version text NOT NULL CHECK (build_version IN ('0.8.3-beta.8','1.0.0')),
  app_open integer NOT NULL CHECK (app_open BETWEEN 1 AND 100000),
  PRIMARY KEY (day,build_version)
);
ALTER TABLE public.aoz_usage_build_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aoz_usage_build_daily FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.aoz_usage_build_daily TO service_role;
CREATE POLICY usage_build_service_read ON public.aoz_usage_build_daily FOR SELECT TO service_role USING (true);
CREATE POLICY usage_build_service_insert ON public.aoz_usage_build_daily FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY usage_build_service_update ON public.aoz_usage_build_daily FOR UPDATE TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.aoz_usage_increment_build(p_counts jsonb,p_build_version text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  open_count integer;
BEGIN
  IF p_build_version IS NULL OR p_build_version NOT IN ('0.8.3-beta.8','1.0.0') THEN
    RAISE EXCEPTION 'invalid build version';
  END IF;
  IF jsonb_typeof(p_counts->'app_open') IS DISTINCT FROM 'number'
     OR (p_counts->>'app_open') !~ '^[0-9]{1,2}$' THEN
    RAISE EXCEPTION 'invalid app_open';
  END IF;
  open_count := (p_counts->>'app_open')::integer;
  IF open_count NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'invalid app_open';
  END IF;

  PERFORM public.aoz_usage_increment(p_counts);
  INSERT INTO public.aoz_usage_build_daily AS daily(day,build_version,app_open)
  VALUES ((now() AT TIME ZONE 'UTC')::date,p_build_version,open_count)
  ON CONFLICT (day,build_version) DO UPDATE
  SET app_open=least(100000,daily.app_open+excluded.app_open);
END;
$function$;
REVOKE ALL ON FUNCTION public.aoz_usage_increment_build(jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_usage_increment_build(jsonb,text) TO service_role;

COMMIT;
