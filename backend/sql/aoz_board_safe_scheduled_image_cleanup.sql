BEGIN;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_cleanup(p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  l board09.listings%ROWTYPE;
  r board09.revisions%ROWTYPE;
  page_size integer;
  lease uuid;
  paths text[];
BEGIN
  IF p_action IS NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN RETURN board09.failure('invalid'); END IF;
  IF p_action='finish' THEN
    lease := (p_input->>'lease_id')::uuid;
    IF lease IS NULL OR jsonb_typeof(p_input->'paths') IS DISTINCT FROM 'array'
      OR jsonb_array_length(p_input->'paths') NOT BETWEEN 1 AND 20 THEN RETURN board09.failure('invalid'); END IF;
    DELETE FROM board09.cleanup WHERE lease_id=lease AND path IN (SELECT jsonb_array_elements_text(p_input->'paths'));
    RETURN '{"ok":true}'::jsonb;
  END IF;
  IF p_action<>'claim' THEN RETURN board09.failure('invalid'); END IF;
  page_size := coalesce((p_input->>'limit')::integer,20);
  IF page_size NOT BETWEEN 1 AND 20 THEN RETURN board09.failure('invalid'); END IF;

  FOR l IN SELECT * FROM board09.listings WHERE state='published' AND expires_at<=now()
    ORDER BY expires_at,id LIMIT 50 FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE board09.listings SET state='expired',removed_at=expires_at,updated_at=now() WHERE id=l.id;
    INSERT INTO public.aoz_board_v09_notices(recipient_id,kind,listing_id)
      VALUES (l.author_id,'expired',l.id);
  END LOOP;

  FOR r IN SELECT candidate.* FROM board09.revisions AS candidate
    WHERE candidate.state='uploading' AND candidate.updated_at<=now()-interval '30 minutes'
    ORDER BY candidate.updated_at,candidate.id LIMIT 50 FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE board09.revisions SET state='cancelled',image_paths='{}',updated_at=now() WHERE id=r.id;
    PERFORM board09.enqueue_paths(r.upload_paths);
  END LOOP;

  FOR l IN SELECT x.* FROM board09.listings AS x
    WHERE x.state IN ('expired','closed','hidden') AND x.removed_at<=now()-interval '7 days'
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id=x.id AND rp.status='open')
      AND EXISTS (SELECT FROM board09.revisions AS candidate WHERE candidate.listing_id=x.id AND cardinality(candidate.image_paths)>0)
      AND NOT EXISTS (SELECT FROM board09.revisions AS candidate WHERE candidate.listing_id=x.id AND candidate.state IN ('uploading','pending'))
    ORDER BY x.removed_at,x.id LIMIT 30 FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM board09.enqueue_paths(ARRAY(
      SELECT DISTINCT file FROM board09.revisions AS candidate CROSS JOIN LATERAL unnest(candidate.image_paths) AS pictures(file)
      WHERE candidate.listing_id=l.id
    ));
    UPDATE board09.revisions SET image_paths='{}' WHERE listing_id=l.id AND cardinality(image_paths)>0;
  END LOOP;

  FOR r IN SELECT candidate.* FROM board09.revisions AS candidate
    JOIN board09.listings AS x ON x.id=candidate.listing_id
    WHERE candidate.state IN ('rejected','superseded','cancelled') AND cardinality(candidate.image_paths)>0
      AND candidate.updated_at<=now()-interval '7 days' AND candidate.id IS DISTINCT FROM x.published_revision_id
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id=x.id AND rp.status='open')
    ORDER BY candidate.updated_at,candidate.id LIMIT 30 FOR UPDATE OF x,candidate SKIP LOCKED
  LOOP
    UPDATE board09.revisions SET image_paths='{}' WHERE id=r.id;
    PERFORM board09.enqueue_paths(ARRAY(
      SELECT file FROM unnest(r.image_paths) AS pictures(file)
      WHERE NOT EXISTS (SELECT FROM board09.revisions AS retained WHERE retained.image_paths @> ARRAY[file])
    ));
  END LOOP;

  DELETE FROM board09.contact_access WHERE ctid IN (
    SELECT ctid FROM board09.contact_access WHERE created_at<=now()-interval '1 day' ORDER BY created_at LIMIT 500
  );

  lease := gen_random_uuid();
  WITH picked AS (
    SELECT path FROM board09.cleanup
    WHERE (lease_until IS NULL OR lease_until<=now()) AND created_at<=now()-interval '5 minutes'
      AND NOT EXISTS (SELECT FROM board09.revisions AS retained WHERE retained.image_paths @> ARRAY[board09.cleanup.path])
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id::text=split_part(board09.cleanup.path,'/',1) AND rp.status='open')
    ORDER BY created_at,path LIMIT page_size FOR UPDATE SKIP LOCKED
  ), leased AS (
    UPDATE board09.cleanup AS item SET lease_id=lease,lease_until=now()+interval '5 minutes'
    FROM picked WHERE item.path=picked.path RETURNING item.path
  )
  SELECT coalesce(array_agg(path ORDER BY path),'{}') INTO paths FROM leased;
  RETURN jsonb_build_object('ok',true,'lease_id',CASE WHEN cardinality(paths)>0 THEN lease END,'paths',paths);
EXCEPTION
  WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN board09.failure('invalid');
END;
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_scheduled_cleanup(p_key text, p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_key IS NULL OR NOT EXISTS(SELECT 1 FROM board09.telegram_dispatch_config WHERE singleton AND enabled AND secret=p_key) THEN
   RETURN jsonb_build_object('ok',false,'error','forbidden');
 END IF;
 RETURN public.aoz_board_v09_cleanup(p_action,p_input);
END $function$
;
CREATE OR REPLACE FUNCTION board09.tick_cleanup(p_url text)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE k text; request_id bigint;
BEGIN
 IF p_url IS NULL OR p_url !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/aoz-board-telegram/cleanup$' THEN RAISE EXCEPTION 'invalid endpoint'; END IF;
 SELECT secret INTO k FROM board09.telegram_dispatch_config WHERE singleton AND enabled;
 IF k IS NULL THEN RETURN NULL; END IF;
 SELECT net.http_post(url:=p_url,headers:=jsonb_build_object('Content-Type','application/json','x-aoz-dispatch-key',k),body:='{}'::jsonb,timeout_milliseconds:=25000) INTO request_id;
 RETURN request_id;
END $function$
;
REVOKE ALL ON FUNCTION public.aoz_board_v09_cleanup(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09_cleanup(text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.aoz_board_v09_scheduled_cleanup(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09_scheduled_cleanup(text,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION board09.tick_cleanup(text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
-- Production-only scheduling: configure the current project's worker endpoint after deploying its Edge Function.
-- SELECT cron.schedule('aoz-board-image-cleanup','*/10 * * * *',$job$select board09.tick_cleanup('https://<CURRENT_PROJECT_REF>.supabase.co/functions/v1/aoz-board-telegram/cleanup')$job$);
