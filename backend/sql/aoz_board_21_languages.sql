-- Board-only locale expansion. No other service, rules, data or quota changes.
BEGIN;
ALTER TABLE board09.notice_languages DROP CONSTRAINT notice_languages_lang_check, ADD CONSTRAINT notice_languages_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'));
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_source_lang_check, ADD CONSTRAINT revisions_source_lang_check CHECK (source_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'));
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT telegram_outbox_lang_check, ADD CONSTRAINT telegram_outbox_lang_check CHECK (lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'));
ALTER TABLE board09_translation.jobs DROP CONSTRAINT jobs_target_lang_check, ADD CONSTRAINT jobs_target_lang_check CHECK (target_lang IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'));
-- Update the deployed validation lists only if their known shapes match.
DO $board21$
DECLARE sig regprocedure; old_def text; old_list text; old8 CONSTANT text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'')'; old9 CONSTANT text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'')'; new_list CONSTANT text := '(''ru'',''en'',''es'',''vi'',''ar'',''zh'',''hr'',''it'',''pt'',''de'',''nl'',''fr'',''zh-hans'',''ja'',''ko'',''th'',''tr'',''pl'',''ms'',''id'',''ka'')';
BEGIN
 FOREACH sig IN ARRAY ARRAY['board09.stage(bigint,text,text,jsonb)'::regprocedure,'public.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure] LOOP
  old_def:=pg_get_functiondef(sig);
  IF position(old9 in old_def)>0 THEN old_list:=old9; ELSE old_list:=old8; END IF;
  IF (length(old_def)-length(replace(old_def,old_list,'')))/length(old_list)<>1 THEN RAISE EXCEPTION 'Unexpected language validation in %, inspect before migration',sig; END IF;
  EXECUTE replace(old_def,old_list,new_list);
 END LOOP;
END
$board21$;
CREATE OR REPLACE FUNCTION board09_translation.language(p_value text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE
   WHEN lower(replace(p_value,'_','-')) ~ '^zh-(hans|cn|sg|my)(-|$)' THEN 'zh-hans'
   WHEN lower(replace(p_value,'_','-')) ~ '^zh-(hant|tw|hk|mo)(-|$)' THEN 'zh'
   WHEN split_part(lower(replace(p_value,'_','-')),'-',1)='in' THEN 'id'
   WHEN split_part(lower(replace(p_value,'_','-')),'-',1) IN ('ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka') THEN split_part(lower(replace(p_value,'_','-')),'-',1)
 END
$$;
COMMIT;
