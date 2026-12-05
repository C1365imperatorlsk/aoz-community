-- Preserve the locale the player selected. Automatic translation keeps its existing coverage.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE board09.notice_languages DROP CONSTRAINT notice_languages_lang_check,
 ADD CONSTRAINT notice_languages_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'));
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_source_lang_check,
 ADD CONSTRAINT revisions_source_lang_check CHECK (source_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'));
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT telegram_outbox_lang_check,
 ADD CONSTRAINT telegram_outbox_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'));

-- Keep the installed moderation and listing rules, changing only the locale check.
DO $migration$
DECLARE
 sig regprocedure;
 original text;
 updated text;
 old_codes constant text := '\(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it''(,''pt'')?\)';
 all_codes constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'',''de'',''nl'',''fr'',''zh-hans'',''ja'',''ko'',''th'',''tr'',''pl'',''ms'',''id'')';
BEGIN
 FOREACH sig IN ARRAY ARRAY['board09.stage(bigint,text,text,jsonb)'::regprocedure,'public.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure] LOOP
  original := pg_get_functiondef(sig);
  IF (SELECT count(*) FROM regexp_matches(original, old_codes, 'g')) <> 1 THEN
   RAISE EXCEPTION 'Review board locale validation in % before applying this migration', sig;
  END IF;
  updated := regexp_replace(original, old_codes, all_codes);
  EXECUTE updated;
 END LOOP;
END
$migration$;
COMMIT;
