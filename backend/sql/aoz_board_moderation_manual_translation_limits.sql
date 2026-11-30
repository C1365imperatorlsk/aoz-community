BEGIN;
CREATE TABLE IF NOT EXISTS board09_translation.admissions(usage_day date NOT NULL,listing_id uuid NOT NULL,target_lang text NOT NULL,cache_key text NOT NULL,PRIMARY KEY(usage_day,listing_id,target_lang,cache_key));
CREATE TABLE IF NOT EXISTS board09.resubmissions(usage_day date NOT NULL,listing_id uuid NOT NULL,revision_id uuid NOT NULL,PRIMARY KEY(usage_day,listing_id,revision_id));
ALTER TABLE board09_translation.admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.resubmissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09_translation.admissions,board09.resubmissions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON board09_translation.admissions,board09.resubmissions TO service_role;
CREATE OR REPLACE FUNCTION board09_translation.get_revision_limited(p_actor bigint, p_listing uuid, p_lang text, p_enqueue boolean, p_revision uuid, p_override boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_source jsonb;
 v_from text;
 v_to text := board09_translation.language(p_lang);
 v_title text;
 v_description text;
 v_key text;
 v_cached board09_translation.cache%rowtype;
 v_state text;
 v_enabled boolean;
 v_day date := (now() at time zone 'UTC')::date;
begin
 if v_to is null then return jsonb_build_object('ok',false,'error','invalid'); end if;
 v_source := board09_translation.revision_source(p_actor,p_listing,p_revision);
 if v_source->>'ok' is distinct from 'true' then
   return jsonb_build_object('ok',false,'error','not_found');
 end if;
 v_from := NULL;
 if v_from = v_to then return jsonb_build_object('ok',true,'state','original'); end if;
 v_title := board09_translation.clean(v_source->>'title');
 v_description := board09_translation.clean(v_source->>'description');
 if v_title = '' or length(v_title) > 100 or length(v_description) > 1500 then
   return jsonb_build_object('ok',true,'state','unavailable');
 end if;
 v_key := board09_translation.content_key(v_title,v_description,v_from,v_to);
 select * into v_cached from board09_translation.cache where cache_key=v_key;
 if found then
   return jsonb_build_object('ok',true,'state','ready','revision_id',v_source->>'revision_id','title',v_cached.title,'description',v_cached.description);
 end if;

 if p_enqueue is distinct from true then return jsonb_build_object('ok',true,'state','disabled'); end if;

 -- Lock only the miss path. The same short lock protects the work queue cap,
 -- admission accounting and administrator toggle from concurrent workers.
 select enabled into v_enabled from board09_translation.settings where singleton for update;
 if not v_enabled then return jsonb_build_object('ok',true,'state','disabled'); end if;
 select * into v_cached from board09_translation.cache where cache_key=v_key;
 if found then
   return jsonb_build_object('ok',true,'state','ready','revision_id',v_source->>'revision_id','title',v_cached.title,'description',v_cached.description);
 end if;
 select state into v_state from board09_translation.jobs where cache_key=v_key;
 if v_state = 'failed' then return jsonb_build_object('ok',true,'state','unavailable'); end if;
 if v_state = 'leased' then return jsonb_build_object('ok',true,'state','pending'); end if;
 if v_state is distinct from 'pending'
    and (select count(*) from board09_translation.jobs where state='pending') >= 500 then
   return jsonb_build_object('ok',true,'state','unavailable');
 end if;
 if v_state is distinct from 'pending' then
   if not exists(select 1 from board09_translation.admissions where usage_day=v_day and listing_id=p_listing and target_lang=v_to and cache_key=v_key) then
     if (select count(*) from board09_translation.admissions where usage_day=v_day and listing_id=p_listing and target_lang=v_to)>=3
       and not (p_override is true and p_revision is not null and public.aoz_board_v09_role(p_actor)='owner') then
       return jsonb_build_object('ok',true,'state','quota');
     end if;
     insert into board09_translation.admissions(usage_day,listing_id,target_lang,cache_key) values(v_day,p_listing,v_to,v_key) on conflict do nothing;
   end if;
 end if;
 insert into board09_translation.jobs (cache_key,actor_id,listing_id,target_lang,moderation_revision_id)
 values (v_key,p_actor,p_listing,v_to,p_revision)
 on conflict (cache_key) do update
 set actor_id=excluded.actor_id, listing_id=excluded.listing_id, moderation_revision_id=excluded.moderation_revision_id, state='pending'
 where board09_translation.jobs.state in ('pending','stale');
 return jsonb_build_object('ok',true,'state','pending');
end
$function$
;
CREATE OR REPLACE FUNCTION board09_translation.get_revision(p_actor bigint, p_listing uuid, p_lang text, p_enqueue boolean, p_revision uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 SELECT board09_translation.get_revision_limited(p_actor,p_listing,p_lang,p_enqueue,p_revision,false)
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09_moderation_translation_control(p_actor bigint, p_listing uuid, p_revision uuid, p_lang text, p_enqueue boolean, p_override boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_revision IS NULL THEN RETURN jsonb_build_object('ok',false,'error','not_found'); END IF;
 IF p_override IS TRUE AND public.aoz_board_v09_role(p_actor) IS DISTINCT FROM 'owner' THEN RETURN jsonb_build_object('ok',false,'error','forbidden'); END IF;
 RETURN board09_translation.get_revision_limited(p_actor,p_listing,p_lang,p_enqueue,p_revision,p_override);
END $function$
;
CREATE OR REPLACE FUNCTION board09.mutation(p_actor bigint, p_role text, p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  l board09.listings%ROWTYPE;
  r board09.revisions%ROWTYPE;
  rep board09.reports%ROWTYPE;
  listing_id uuid := (p_input->>'id')::uuid;
  revision_id uuid := (p_input->>'revision_id')::uuid;
  decision text := p_input->>'decision';
  explanation text := nullif(btrim(p_input->>'reason'),'');
  category_enabled boolean;
  report_status text;
  v_day date := (now() at time zone 'UTC')::date;
BEGIN
  IF p_action = 'resolve_report' THEN
    IF p_role NOT IN ('owner','moderator') THEN RETURN board09.failure('forbidden'); END IF;
    report_status := p_input->>'status';
    IF report_status IS NULL OR report_status NOT IN ('resolved','dismissed') THEN RETURN board09.failure('invalid'); END IF;
    UPDATE board09.reports SET status=report_status,resolved_at=now()
    WHERE id=(p_input->>'report_id')::uuid AND status='open' RETURNING * INTO rep;
    IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
    INSERT INTO public.aoz_board_v09_notices (recipient_id,kind,listing_id,data)
    VALUES (rep.reporter_id,'report_resolved',rep.listing_id,jsonb_build_object('status',report_status));
    RETURN '{"ok":true}'::jsonb;
  END IF;

  SELECT * INTO l FROM board09.listings WHERE id=listing_id FOR UPDATE;
  IF NOT FOUND OR (l.state='deleted' AND p_action NOT IN ('delete','block'))
  THEN RETURN board09.failure('not_found'); END IF;

  IF p_action='block' THEN
    IF l.author_id=p_actor THEN RETURN board09.failure('self_action'); END IF;
    IF jsonb_typeof(p_input->'blocked') IS DISTINCT FROM 'boolean' THEN RETURN board09.failure('invalid'); END IF;
    IF (p_input->>'blocked')::boolean THEN
      SELECT * INTO r FROM board09.revisions WHERE id=l.published_revision_id;
      IF NOT FOUND OR (NOT board09.can_see(p_actor,l,r) AND NOT EXISTS (
        SELECT FROM board09.blocks WHERE viewer_id=p_actor AND seller_id=l.author_id
      )) THEN RETURN board09.failure('not_found'); END IF;
      INSERT INTO board09.blocks VALUES (p_actor,l.author_id) ON CONFLICT DO NOTHING;
    ELSE
      DELETE FROM board09.blocks WHERE viewer_id=p_actor AND seller_id=l.author_id;
    END IF;
    RETURN '{"ok":true}'::jsonb;
  END IF;

  IF p_action='report' THEN
    IF l.author_id=p_actor THEN RETURN board09.failure('self_action'); END IF;
    SELECT * INTO r FROM board09.revisions WHERE id=l.published_revision_id;
    IF NOT FOUND OR NOT board09.can_see(p_actor,l,r) THEN RETURN board09.failure('not_found'); END IF;
    IF explanation IS NULL OR explanation NOT IN ('spam','scam','prohibited','abuse','other') THEN RETURN board09.failure('invalid'); END IF;
    PERFORM pg_advisory_xact_lock(90410,hashint8(p_actor));
    IF (SELECT count(*) FROM board09.reports WHERE reporter_id=p_actor AND created_at>now()-interval '1 day')>=10
    THEN RETURN board09.failure('quota'); END IF;
    INSERT INTO board09.reports (listing_id,revision_id,reporter_id,reason,note)
    VALUES (l.id,r.id,p_actor,explanation,coalesce(btrim(p_input->>'note'),'')) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN board09.failure('already_reported'); END IF;
    RETURN '{"ok":true}'::jsonb;
  END IF;

  IF p_action='moderate' THEN
    IF p_role NOT IN ('owner','moderator') OR (p_role='moderator' AND p_actor=l.author_id)
    THEN RETURN board09.failure('forbidden'); END IF;
    IF decision='reject' AND (explanation IS NULL OR explanation NOT IN ('mod_photos_unreadable','mod_photos_inappropriate','mod_wrong_category','mod_missing_details','mod_misleading','mod_prohibited','mod_duplicate')) THEN RETURN board09.failure('reason_required'); END IF;
    IF length(explanation)>500 OR decision IS NULL OR decision NOT IN ('approve','reject','hide')
    THEN RETURN board09.failure('invalid'); END IF;
    IF decision='hide' THEN
      IF l.state <> 'published' OR (revision_id IS NOT NULL AND revision_id <> l.published_revision_id)
      THEN RETURN board09.failure('state'); END IF;
      UPDATE board09.listings SET state='hidden',removed_at=now(),updated_at=now() WHERE id=l.id;
      UPDATE board09.revisions SET state='cancelled',updated_at=now() WHERE board09.revisions.listing_id=l.id AND state IN ('pending','uploading');
      INSERT INTO public.aoz_board_v09_notices (recipient_id,kind,listing_id,data)
      VALUES (l.author_id,'hidden',l.id,jsonb_build_object('reason',explanation));
      RETURN '{"ok":true,"status":"hidden"}'::jsonb;
    END IF;
    SELECT * INTO r FROM board09.revisions WHERE id=revision_id AND board09.revisions.listing_id=l.id FOR UPDATE;
    IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
    IF r.state=(CASE decision WHEN 'approve' THEN 'approved' ELSE 'rejected' END) THEN
      RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status',r.state);
    END IF;
    IF r.state<>'pending' THEN RETURN board09.failure('state'); END IF;
    IF decision='approve' THEN
      IF p_actor<>l.author_id AND public.aoz_board_v09_role(l.author_id)='blocked' THEN RETURN board09.failure('forbidden'); END IF;
      SELECT enabled INTO category_enabled FROM board09.categories WHERE game=r.game AND category=r.category FOR SHARE;
      IF NOT coalesce(category_enabled,false) THEN RETURN board09.failure('category_disabled'); END IF;
      IF r.intent='edit' AND l.published_revision_id IS NOT NULL AND (l.state<>'published' OR l.expires_at<=now())
      THEN RETURN board09.failure('state'); END IF;
      UPDATE board09.revisions SET state='superseded',updated_at=now() WHERE id=l.published_revision_id;
      UPDATE board09.revisions SET state='approved',reason=NULL,updated_at=now() WHERE id=r.id;
      UPDATE board09.listings SET state='published',published_revision_id=r.id,
        published_at=CASE WHEN r.intent='edit' AND l.published_at IS NOT NULL THEN l.published_at ELSE now() END,
        expires_at=CASE WHEN r.intent='edit' AND l.expires_at IS NOT NULL THEN l.expires_at ELSE now()+interval '30 days' END,
        contact_revoked=false,removed_at=NULL,updated_at=now() WHERE id=l.id;
    ELSE
      UPDATE board09.revisions SET state='rejected',reason=explanation,updated_at=now() WHERE id=r.id;
      UPDATE board09.listings SET updated_at=now() WHERE id=l.id;
    END IF;
    INSERT INTO public.aoz_board_v09_notices (recipient_id,kind,listing_id,data)
    VALUES (l.author_id,CASE decision WHEN 'approve' THEN 'approved' ELSE 'rejected' END,l.id,
      jsonb_build_object('reason',explanation,'revision_id',r.id));
    RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status',
      CASE decision WHEN 'approve' THEN 'approved' ELSE 'rejected' END);
  END IF;

  IF l.author_id<>p_actor THEN RETURN board09.failure('not_found'); END IF;
  IF p_action IN ('close','delete') THEN
    IF p_action='close' AND l.state NOT IN ('published','expired','closed') THEN RETURN board09.failure('state'); END IF;
    IF l.state <> (CASE p_action WHEN 'close' THEN 'closed' ELSE 'deleted' END) THEN
      UPDATE board09.listings SET state=CASE p_action WHEN 'close' THEN 'closed' ELSE 'deleted' END,
        removed_at=now(),updated_at=now() WHERE id=l.id;
      UPDATE board09.revisions SET state='cancelled',updated_at=now()
      WHERE board09.revisions.listing_id=l.id AND state IN ('uploading','pending');
      IF p_action='delete' THEN
        PERFORM board09.enqueue_paths(ARRAY(
          SELECT DISTINCT path FROM board09.revisions AS candidate CROSS JOIN LATERAL unnest(candidate.image_paths) AS images(path)
          WHERE candidate.listing_id=l.id
        ));
        UPDATE board09.revisions SET image_paths='{}' WHERE board09.revisions.listing_id=l.id AND cardinality(image_paths)>0;
      END IF;
    END IF;
    RETURN '{"ok":true}'::jsonb;
  END IF;

  SELECT * INTO r FROM board09.revisions WHERE id=revision_id AND board09.revisions.listing_id=l.id FOR UPDATE;
  IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
  IF p_action='abort_upload' THEN
    IF r.state='uploading' THEN
      PERFORM board09.enqueue_paths(r.upload_paths);
      UPDATE board09.revisions SET state='cancelled',image_paths='{}',updated_at=now() WHERE id=r.id;
    END IF;
    RETURN '{"ok":true}'::jsonb;
  END IF;
  IF r.state IN ('pending','approved','rejected','superseded') THEN
    RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status',r.state);
  END IF;
  IF r.state<>'uploading' THEN RETURN board09.failure('state'); END IF;
  SELECT enabled INTO category_enabled FROM board09.categories WHERE game=r.game AND category=r.category FOR SHARE;
  IF NOT coalesce(category_enabled,false) THEN RETURN board09.failure('category_disabled'); END IF;
  IF r.intent IN ('edit','renew') THEN
    IF (SELECT count(*) FROM board09.resubmissions AS rs WHERE rs.usage_day=v_day AND rs.listing_id=l.id)>=3 THEN RETURN board09.failure('rate'); END IF;
    INSERT INTO board09.resubmissions(usage_day,listing_id,revision_id) VALUES(v_day,l.id,r.id) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE board09.revisions SET state='superseded',updated_at=now()
  WHERE board09.revisions.listing_id=l.id AND state='pending';
  UPDATE board09.revisions SET state='pending',updated_at=now() WHERE id=r.id;
  UPDATE board09.listings SET updated_at=now(),contact_revoked=(contact_revoked OR r.contact_username IS NULL) WHERE id=l.id;
  RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status','pending');
END;
$function$
;
CREATE OR REPLACE FUNCTION board09.prune_daily_limits()
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 DELETE FROM board09_translation.admissions WHERE usage_day < (now() AT TIME ZONE 'UTC')::date-7;
 DELETE FROM board09.resubmissions WHERE usage_day < (now() AT TIME ZONE 'UTC')::date-7;
$function$
;
REVOKE ALL ON FUNCTION board09_translation.get_revision_limited(bigint,uuid,text,boolean,uuid,boolean),public.aoz_board_v09_moderation_translation_control(bigint,uuid,uuid,text,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09_translation.get_revision_limited(bigint,uuid,text,boolean,uuid,boolean),public.aoz_board_v09_moderation_translation_control(bigint,uuid,uuid,text,boolean,boolean) TO service_role;
REVOKE ALL ON FUNCTION board09.prune_daily_limits() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
-- Schedule on intended environment after validation: SELECT cron.schedule('aoz-board-daily-limits-retention','29 1 * * *',$job$select board09.prune_daily_limits()$job$);
