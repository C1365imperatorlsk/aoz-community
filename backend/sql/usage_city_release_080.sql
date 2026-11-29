BEGIN;

ALTER TABLE public.aoz_usage_daily
  DROP CONSTRAINT aoz_usage_daily_metric_check,
  ADD CONSTRAINT aoz_usage_daily_metric_check CHECK (metric IN (
    'app_open', 'section_build', 'section_titan', 'section_editor', 'section_download',
    'section_feedback', 'section_install', 'section_tools', 'section_guides', 'section_legal',
    'section_board', 'section_home', 'calc_building', 'calc_city', 'calc_titan',
    'editor_copy', 'share', 'download_v3_android', 'download_v3_ios', 'download_v3_telegram',
    'download_v1_universal', 'feedback_open_telegram', 'section_plane', 'section_officer', 'section_biolab',
    'section_island', 'interact_plane', 'interact_officer', 'interact_biolab', 'interact_island',
    'lang_ru', 'lang_en', 'lang_es', 'lang_vi', 'lang_ar',
    'lang_zh', 'lang_hr', 'lang_it', 'platform_android', 'platform_ios',
    'platform_desktop', 'platform_web', 'platform_other', 'release_0_7_78', 'release_0_7_79',
    'release_0_7_80', 'release_0_7_81', 'section_tech', 'interact_tech', 'section_city',
    'release_0_8_0', 'active_30s', 'active_120s', 'active_300s'
  ));

CREATE OR REPLACE FUNCTION public.aoz_usage_increment(p_counts jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare k text; v jsonb; n integer; begin
 if jsonb_typeof(p_counts) is distinct from 'object' or pg_catalog.pg_column_size(p_counts)>2048 then raise exception 'invalid batch'; end if;
 for k,v in select key,value from pg_catalog.jsonb_each(p_counts) order by key loop
   if k not in ('app_open','section_build','section_titan','section_editor','section_download','section_feedback','section_install','section_tools','section_guides','section_legal','section_board','section_home','calc_building','calc_city','calc_titan','editor_copy','share','download_v3_android','download_v3_ios','download_v3_telegram','download_v1_universal','feedback_open_telegram','section_plane','section_officer','section_biolab','section_island','interact_plane','interact_officer','interact_biolab','interact_island','lang_ru','lang_en','lang_es','lang_vi','lang_ar','lang_zh','lang_hr','lang_it','platform_android','platform_ios','platform_desktop','platform_web','platform_other','release_0_7_78','release_0_7_79','release_0_7_80','release_0_7_81','section_tech','interact_tech','section_city','release_0_8_0','active_30s','active_120s','active_300s') or jsonb_typeof(v)!='number' or v::text !~ '^[0-9]{1,2}$' then raise exception 'invalid metric'; end if;
   n:=v::text::integer; if n<1 or n>20 then raise exception 'invalid count'; end if;
   insert into public.aoz_usage_daily(day,metric,count) values ((now() at time zone 'UTC')::date,k,n)
   on conflict(day,metric) do update set count=least(100000,aoz_usage_daily.count+excluded.count);
 end loop;
end; $function$;

COMMIT;
