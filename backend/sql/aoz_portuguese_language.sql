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
-- Analytics must accept the new locale at both storage and RPC layers.
ALTER TABLE public.aoz_usage_daily DROP CONSTRAINT aoz_usage_daily_metric_check,
 ADD CONSTRAINT aoz_usage_daily_metric_check CHECK (metric IN ('app_open','section_build','section_titan','section_editor','section_download','section_feedback','section_install','section_tools','section_guides','section_legal','section_board','section_home','calc_building','calc_city','calc_titan','editor_copy','share','download_v3_android','download_v3_ios','download_v3_telegram','download_v1_universal','feedback_open_telegram','section_plane','section_officer','section_biolab','section_island','interact_plane','interact_officer','interact_biolab','interact_island','lang_ru','lang_en','lang_es','lang_vi','lang_ar','lang_zh','lang_hr','lang_it','lang_pt','platform_android','platform_ios','platform_desktop','platform_web','platform_other','release_0_7_78','release_0_7_79','release_0_7_80','release_0_7_81','section_tech','interact_tech','section_city','release_0_8_0','active_30s','active_120s','active_300s'));
DO $usage$
DECLARE
  sig regprocedure := 'public.aoz_usage_increment(jsonb)'::regprocedure;
  old_def text := pg_get_functiondef(sig);
  old_fragment constant text := '''lang_it'',''platform_android''';
  new_fragment constant text := '''lang_it'',''lang_pt'',''platform_android''';
BEGIN
  IF (length(old_def)-length(replace(old_def,old_fragment,'')))/length(old_fragment) <> 1 THEN
    RAISE EXCEPTION 'Analytics language validation changed, review migration';
  END IF;
  EXECUTE replace(old_def,old_fragment,new_fragment);
END
$usage$;
-- Extend the existing translation queue without recreating tables or losing jobs.
ALTER TABLE board09_translation.jobs DROP CONSTRAINT jobs_target_lang_check,
 ADD CONSTRAINT jobs_target_lang_check CHECK (target_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt'));
DO $translation$
DECLARE
 sig regprocedure := 'board09_translation.language(text)'::regprocedure;
 old_def text := pg_get_functiondef(sig);
 old_fragment constant text := 'when ''hr'' then ''hr'' when ''it'' then ''it''';
 new_fragment constant text := old_fragment || ' when ''pt'' then ''pt'' when ''pt-br'' then ''pt'' when ''pt-pt'' then ''pt''';
BEGIN
 IF (length(old_def)-length(replace(old_def,old_fragment,'')))/length(old_fragment) <> 1 THEN
   RAISE EXCEPTION 'Translation language validation changed, review migration';
 END IF;
 EXECUTE replace(old_def,old_fragment,new_fragment);
END
$translation$;
COMMIT;
