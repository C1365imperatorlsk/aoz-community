-- Apply only as part of the complete Portuguese release.
BEGIN;
ALTER TABLE board09.notice_languages DROP CONSTRAINT notice_languages_lang_check, ADD CONSTRAINT notice_languages_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt'));
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_source_lang_check, ADD CONSTRAINT revisions_source_lang_check CHECK (source_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt'));
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT telegram_outbox_lang_check, ADD CONSTRAINT telegram_outbox_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt'));
ALTER TABLE public.aoz_subscribers DROP CONSTRAINT aoz_subscribers_language_check, ADD CONSTRAINT aoz_subscribers_language_check CHECK (language IN ('ru','en','es','vi','ar','zh','hr','it','pt'));
DO $migration$
DECLARE
  sig regprocedure;
  old_def text;
  new_def text;
  old_list constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'')';
  new_list constant text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'')';
BEGIN
  FOREACH sig IN ARRAY ARRAY[
    'board09.stage(bigint,text,text,jsonb)'::regprocedure,
    'public.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure,
    'public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean)'::regprocedure
  ] LOOP
    old_def := pg_get_functiondef(sig);
    IF (length(old_def)-length(replace(old_def,old_list,'')))/length(old_list) <> 1 THEN
      RAISE EXCEPTION 'Language validation changed in %, review migration',sig;
    END IF;
    new_def := replace(old_def,old_list,new_list);
    EXECUTE new_def;
  END LOOP;
END
$migration$;
COMMIT;
