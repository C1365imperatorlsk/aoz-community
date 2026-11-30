BEGIN;
ALTER TABLE board09_translation.cache ADD COLUMN IF NOT EXISTS unused_since timestamptz;
CREATE OR REPLACE FUNCTION board09.prune_expired_records(p_apply boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_id uuid; n integer:=0; a integer:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(90420261201) THEN RETURN jsonb_build_object('ok',true,'busy',true); END IF;
 FOR v_id IN
  SELECT l.id FROM board09.listings l
  WHERE ((l.state='deleted' AND l.removed_at<=now()-interval '24 hours')
      OR (l.state IN ('closed','expired') AND l.removed_at<=now()-interval '7 days'))
    AND NOT EXISTS(SELECT 1 FROM board09.revisions r WHERE r.listing_id=l.id AND (r.state IN ('pending','uploading') OR cardinality(r.image_paths)>0))
    AND NOT EXISTS(SELECT 1 FROM board09.reports r WHERE r.listing_id=l.id AND (r.status='open' OR coalesce(r.resolved_at,r.created_at)>now()-interval '90 days'))
    AND NOT EXISTS(SELECT 1 FROM board09.cleanup c WHERE split_part(c.path,'/',1)=l.id::text)
    AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='aoz-board-v09-private' AND split_part(o.name,'/',1)=l.id::text)
    AND NOT EXISTS(SELECT 1 FROM board09.telegram_outbox o JOIN public.aoz_board_v09_notices m ON m.id=o.notice_id WHERE m.listing_id=l.id AND o.state IN ('queued','sending'))
    AND NOT EXISTS(SELECT 1 FROM board09_translation.jobs j WHERE j.listing_id=l.id AND j.state='leased' AND j.lease_until>now())
  ORDER BY l.removed_at,l.id LIMIT 20 FOR UPDATE OF l SKIP LOCKED
 LOOP
  IF p_apply IS TRUE THEN
   DELETE FROM board09_translation.jobs WHERE listing_id=v_id AND (state<>'leased' OR lease_until<=now());
   DELETE FROM board09.telegram_outbox o USING public.aoz_board_v09_notices m WHERE o.notice_id=m.id AND m.listing_id=v_id;
   DELETE FROM public.aoz_board_v09_notices WHERE listing_id=v_id;
   DELETE FROM board09.requests WHERE listing_id=v_id;
   DELETE FROM board09.reports WHERE listing_id=v_id;
   UPDATE board09.listings SET published_revision_id=NULL,published_at=NULL,expires_at=NULL WHERE id=v_id;
   DELETE FROM board09.revisions WHERE listing_id=v_id;
   DELETE FROM board09.listings WHERE id=v_id;
  END IF;
  n:=n+1;
 END LOOP;
 IF p_apply IS TRUE THEN
  DELETE FROM board09.audit WHERE id IN (SELECT id FROM board09.audit WHERE created_at<=now()-interval '90 days' ORDER BY created_at,id LIMIT 500);
  GET DIAGNOSTICS a=ROW_COUNT;
 ELSE
  SELECT count(*) INTO a FROM (SELECT 1 FROM board09.audit WHERE created_at<=now()-interval '90 days' LIMIT 500) x;
 END IF;
 RETURN jsonb_build_object('ok',true,'applied',p_apply IS TRUE,'listings',n,'audit',a);
END $function$
;
CREATE OR REPLACE FUNCTION board09_translation.prune_unused_cache(p_apply boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE marked integer:=0; removed integer:=0; jobs_removed integer:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(90420261202) THEN RETURN jsonb_build_object('ok',true,'busy',true); END IF;
 IF p_apply IS NOT TRUE THEN
  RETURN jsonb_build_object('ok',true,'applied',false,'marked_candidates',(SELECT count(*) FROM board09_translation.cache WHERE unused_since<=now()-interval '7 days'));
 END IF;
 PERFORM 1 FROM board09_translation.settings WHERE singleton FOR UPDATE;
 WITH live AS MATERIALIZED (
  SELECT DISTINCT board09_translation.content_key(board09_translation.clean(r.title),board09_translation.clean(r.description),src.lang,dst.lang) AS key
  FROM board09.revisions r JOIN board09.listings l ON l.id=r.listing_id
  CROSS JOIN unnest(ARRAY['ru','en','es','vi','ar','zh','hr','it','pt']::text[]) dst(lang)
  CROSS JOIN LATERAL (VALUES(NULL::text),(r.source_lang)) src(lang)
  WHERE (l.published_revision_id=r.id AND l.state IN ('published','closed','expired','hidden'))
     OR (l.state<>'deleted' AND r.state IN ('pending','uploading'))
     OR EXISTS(SELECT 1 FROM board09.reports rp WHERE rp.listing_id=l.id AND rp.status='open')
 ), marks AS (
  SELECT c.cache_key,CASE WHEN live.key IS NOT NULL THEN NULL::timestamptz ELSE coalesce(c.unused_since,now()) END AS stamp
  FROM board09_translation.cache c LEFT JOIN live ON live.key=c.cache_key
 )
 UPDATE board09_translation.cache c SET unused_since=m.stamp FROM marks m WHERE c.cache_key=m.cache_key AND c.unused_since IS DISTINCT FROM m.stamp;
 GET DIAGNOSTICS marked=ROW_COUNT;
 WITH candidates AS MATERIALIZED (
  SELECT c.cache_key FROM board09_translation.cache c
  WHERE c.unused_since<=now()-interval '7 days'
    AND NOT EXISTS(SELECT 1 FROM board09_translation.jobs j WHERE j.cache_key=c.cache_key AND j.state='leased')
  ORDER BY c.unused_since,c.cache_key LIMIT 100 FOR UPDATE OF c SKIP LOCKED
 ), dj AS (DELETE FROM board09_translation.jobs j USING candidates c WHERE j.cache_key=c.cache_key RETURNING j.id),
 dc AS (DELETE FROM board09_translation.cache t USING candidates c WHERE t.cache_key=c.cache_key RETURNING t.cache_key)
 SELECT (SELECT count(*) FROM dc),(SELECT count(*) FROM dj) INTO removed,jobs_removed;
 RETURN jsonb_build_object('ok',true,'applied',true,'marks_changed',marked,'cache_removed',removed,'jobs_removed',jobs_removed);
END $function$
;
REVOKE ALL ON FUNCTION board09.prune_expired_records(boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION board09_translation.prune_unused_cache(boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
-- Install schedules only in the intended live environment after rollback tests and verified backup.
-- SELECT cron.schedule('aoz-board-record-retention','*/10 * * * *',$job$select board09.prune_expired_records(true)$job$);
-- SELECT cron.schedule('aoz-board-cache-retention','17 * * * *',$job$select board09_translation.prune_unused_cache(true)$job$);
