-- Preferences and manual news variants accept every Hub locale. No messages are queued here.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.aoz_subscribers DROP CONSTRAINT aoz_subscribers_language_check,
 ADD CONSTRAINT aoz_subscribers_language_check CHECK (language IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'));

DO $migration$
DECLARE
 sig regprocedure;
 original text;
 old_codes constant text := '\(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it''(,''pt'')?\)';
 all_codes constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'',''de'',''nl'',''fr'',''zh-hans'',''ja'',''ko'',''th'',''tr'',''pl'',''ms'',''id'')';
BEGIN
 FOREACH sig IN ARRAY ARRAY[
  'public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean)'::regprocedure,
  'public.aoz_news_eligible(text)'::regprocedure,
  'public.aoz_news_preview(bigint,text,jsonb)'::regprocedure
 ] LOOP
  original := pg_get_functiondef(sig);
  IF (SELECT count(*) FROM regexp_matches(original, old_codes, 'g')) <> 1 THEN
   RAISE EXCEPTION 'Review notification locale validation in % before applying this migration', sig;
  END IF;
  EXECUTE regexp_replace(original, old_codes, all_codes);
 END LOOP;
END
$migration$;
COMMIT;
