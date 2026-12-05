-- Apply after usage_build_release.sql. Preserve every existing metric and historical aggregate.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE
 old_metric constant text := '''lang_it''';
 additional constant text := ',''lang_de'',''lang_nl'',''lang_fr'',''lang_zh-hans'',''lang_ja'',''lang_ko'',''lang_th'',''lang_tr'',''lang_pl'',''lang_ms'',''lang_id''';
 old_build constant text := '(''0.8.3-beta.8'',''1.0.0'')';
 new_build constant text := '(''0.8.3-beta.8'',''0.8.3-beta.9'',''1.0.0'')';
 old_def text;
 constraint_def text;
BEGIN
 SELECT pg_get_constraintdef(oid) INTO STRICT constraint_def FROM pg_constraint
 WHERE conrelid='public.aoz_usage_daily'::regclass AND conname='aoz_usage_daily_metric_check';
 IF position(old_metric in constraint_def)=0 THEN RAISE EXCEPTION 'Review usage table metrics'; END IF;
 IF position('''lang_pt''' in constraint_def)>0 THEN
  constraint_def := replace(constraint_def,'''lang_pt''','''lang_pt'''||additional);
 ELSE
  constraint_def := replace(constraint_def,old_metric,old_metric||',''lang_pt'''||additional);
 END IF;
 ALTER TABLE public.aoz_usage_daily DROP CONSTRAINT aoz_usage_daily_metric_check;
 EXECUTE 'ALTER TABLE public.aoz_usage_daily ADD CONSTRAINT aoz_usage_daily_metric_check '||constraint_def;

 old_def := pg_get_functiondef('public.aoz_usage_increment(jsonb)'::regprocedure);
 IF position(old_metric in old_def)=0 THEN RAISE EXCEPTION 'Review usage RPC metrics'; END IF;
 IF position('''lang_pt''' in old_def)>0 THEN
  old_def := replace(old_def,'''lang_pt''','''lang_pt'''||additional);
 ELSE
  old_def := replace(old_def,old_metric,old_metric||',''lang_pt'''||additional);
 END IF;
 EXECUTE old_def;

 old_def := pg_get_functiondef('public.aoz_usage_increment_build(jsonb,text)'::regprocedure);
 IF position(old_build in old_def)=0 THEN RAISE EXCEPTION 'Review usage RPC build versions'; END IF;
 ALTER TABLE public.aoz_usage_build_daily DROP CONSTRAINT aoz_usage_build_daily_build_version_check,
  ADD CONSTRAINT aoz_usage_build_daily_build_version_check CHECK (build_version IN ('0.8.3-beta.8','0.8.3-beta.9','1.0.0'));
 EXECUTE replace(old_def,old_build,new_build);
END
$migration$;
COMMIT;
