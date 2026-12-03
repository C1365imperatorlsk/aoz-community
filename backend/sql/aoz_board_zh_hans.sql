-- Staged alongside the complete Hub locale release. Not auto-applied.
-- Requires aoz_portuguese_language.sql and the existing board/cache migrations.
-- Do not enable AOZ_BOARD_ZH_HANS_ENABLED before storage and a closed-board test pass.
BEGIN;

ALTER TABLE board09.notice_languages DROP CONSTRAINT notice_languages_lang_check,
 ADD CONSTRAINT notice_languages_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','zh-hans'));
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_source_lang_check,
 ADD CONSTRAINT revisions_source_lang_check CHECK (source_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','zh-hans'));
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT telegram_outbox_lang_check,
 ADD CONSTRAINT telegram_outbox_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','zh-hans'));
ALTER TABLE public.aoz_subscribers DROP CONSTRAINT aoz_subscribers_language_check,
 ADD CONSTRAINT aoz_subscribers_language_check CHECK (language IN ('ru','en','es','vi','ar','zh','hr','it','pt','zh-hans'));
ALTER TABLE board09_translation.jobs DROP CONSTRAINT jobs_target_lang_check,
 ADD CONSTRAINT jobs_target_lang_check CHECK (target_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','zh-hans'));

-- Preserve the exact existing function body and grants except for the locale allowlist.
-- Require exactly one match each; differences abort the transaction for review.
DO $validators$
DECLARE
 sig regprocedure;
 ddl text;
 old_list constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'')';
 new_list constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'',''zh-hans'')';
BEGIN
 FOREACH sig IN ARRAY ARRAY[
  'board09.stage(bigint,text,text,jsonb)'::regprocedure,
  'public.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure,
  'public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean)'::regprocedure
 ] LOOP
  ddl := pg_get_functiondef(sig);
  IF (length(ddl)-length(replace(ddl,old_list,'')))/length(old_list) <> 1 THEN
   RAISE EXCEPTION 'Language validation changed in %, review migration',sig;
  END IF;
  EXECUTE replace(ddl,old_list,new_list);
 END LOOP;
END $validators$;

CREATE OR REPLACE FUNCTION board09_translation.language(p_value text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $language$
 WITH locale(tag) AS (SELECT pg_catalog.replace(pg_catalog.lower(pg_catalog.btrim(p_value)), '_', '-'))
 SELECT CASE
  WHEN tag !~ '^[a-z]{2,3}(-[a-z0-9]{1,8})*$' THEN NULL
  WHEN tag = 'zh' OR tag ~ '^zh-hant(-|$)' THEN 'zh'
  WHEN tag ~ '^zh-hans(-|$)' THEN 'zh-hans'
  WHEN tag ~ '^zh-(tw|hk|mo)(-|$)' THEN 'zh'
  WHEN tag ~ '^zh-(cn|sg|my)(-|$)' THEN 'zh-hans'
  WHEN tag IN ('pt-br','pt-pt') THEN 'pt'
  WHEN tag IN ('ru','en','es','vi','ar','hr','it','pt') THEN tag
 END FROM locale
$language$;

-- The cache identity already contains source AND target. Extend only the
-- list of live target codes used by retention; do not invalidate any entry.
DO $retention$
DECLARE
 sig regprocedure := 'board09_translation.prune_unused_cache(boolean)'::regprocedure;
 ddl text := pg_get_functiondef(sig);
 old_list constant text := 'ARRAY[''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'']';
 new_list constant text := 'ARRAY[''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'',''zh-hans'']';
BEGIN
 IF (length(ddl)-length(replace(ddl,old_list,'')))/length(old_list) <> 1 THEN
  RAISE EXCEPTION 'Cache retention validation changed, review migration';
 END IF;
 EXECUTE replace(ddl,old_list,new_list);
END $retention$;
COMMIT;
