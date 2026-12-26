BEGIN;
SET LOCAL lock_timeout='5s';
-- Keep the installed rules, translation and seller-consent implementations intact.
ALTER FUNCTION public.aoz_board_v09(bigint,text,text,jsonb) SET SCHEMA board09;
ALTER FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb) SET SCHEMA board09;
ALTER TABLE public.aoz_board_v09_notices DROP CONSTRAINT aoz_board_v09_notices_kind_check,
 ADD CONSTRAINT aoz_board_v09_notices_kind_check CHECK(kind IN ('approved','rejected','hidden','expired','report_resolved','translation_quota','moderation_pending','moderator_assigned'));
ALTER TABLE board09.telegram_outbox ALTER COLUMN listing_id DROP NOT NULL,
 DROP CONSTRAINT telegram_outbox_kind_check,
 ADD CONSTRAINT telegram_outbox_kind_check CHECK(kind IN ('approved','rejected','expired','hidden','moderation_pending','moderator_assigned')),
 ADD CONSTRAINT board09_assignment_only CHECK((listing_id IS NULL)=(kind='moderator_assigned'));
ALTER TABLE board09.listings ADD COLUMN IF NOT EXISTS review_version bigint NOT NULL DEFAULT 0;
ALTER TABLE board09.audit ADD COLUMN IF NOT EXISTS revision_id uuid, ADD COLUMN IF NOT EXISTS review_reason text;
CREATE INDEX board09_team_history ON board09.audit(created_at DESC);
CREATE INDEX board09_team_notices ON board09.telegram_outbox(recipient_id,updated_at DESC) WHERE kind='moderator_assigned';

CREATE FUNCTION public.aoz_board_v09(p_actor bigint,p_username text,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 role_now text; old_role text; target bigint; result jsonb; decision text:=p_input->>'decision';
 l board09.listings%ROWTYPE; r board09.revisions%ROWTYPE; notice uuid; page_no int;
BEGIN
 IF p_actor IS NULL OR p_actor<=0 OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN RETURN board09.failure('invalid'); END IF;
 -- Serialize changes to the team against access and decisions, in that order.
 IF p_action='set_user' THEN PERFORM pg_advisory_xact_lock(908711,21);
 ELSE PERFORM pg_advisory_xact_lock_shared(908711,21); END IF;
 role_now:=public.aoz_board_v09_role(p_actor);
 IF p_action='set_user' THEN
  IF role_now<>'owner' THEN RETURN board09.failure('forbidden'); END IF;
  target:=(p_input->>'telegram_id')::bigint;
  old_role:=public.aoz_board_v09_role(target);
  IF p_input->>'revoke'='true' THEN
   IF old_role<>'moderator' THEN RETURN board09.failure('processed'); END IF;
   -- Revoking a board grant must not remove previously approved tester access.
   p_input:=p_input||jsonb_build_object('role',CASE WHEN EXISTS(
     SELECT FROM public.aoz_board_v09_notices n WHERE n.recipient_id=target AND n.kind='moderator_assigned'
      AND NOT n.data?'inactive' AND n.data->>'previous_role'='tester'
   ) THEN 'tester' ELSE 'member' END);
  END IF;
  IF p_input->>'role'='moderator' THEN
   IF old_role IN ('blocked','owner') OR p_input->>'verified_chat' IS DISTINCT FROM target::text OR target IS NULL THEN RETURN board09.failure('forbidden'); END IF;
   IF old_role='moderator' THEN RETURN '{"ok":true,"unchanged":true}'::jsonb; END IF;
  END IF;
  result:=board09.aoz_board_v09(p_actor,p_username,p_action,p_input);
  IF result->>'ok'='true' THEN
   IF old_role='moderator' THEN
    UPDATE board09.telegram_outbox SET state='failed',last_error='role_revoked',updated_at=now()
      WHERE recipient_id=target AND kind IN ('moderation_pending','moderator_assigned') AND state='queued';
    UPDATE public.aoz_board_v09_notices SET read_at=coalesce(read_at,now()),data=data||'{"inactive":true}'::jsonb
      WHERE recipient_id=target AND kind IN ('moderation_pending','moderator_assigned') AND NOT data?'inactive';
   ELSIF p_input->>'role'='moderator' THEN
    INSERT INTO public.aoz_board_v09_notices(recipient_id,kind,data) VALUES(target,'moderator_assigned',jsonb_build_object('previous_role',old_role)) RETURNING id INTO notice;
    INSERT INTO board09.telegram_outbox(notice_id,recipient_id,kind,lang,title)
     VALUES(notice,target,'moderator_assigned',coalesce((SELECT lang FROM board09.notice_languages WHERE telegram_id=target),'en'),'');
   END IF;
  END IF;
  RETURN result;
 END IF;
 IF p_action='resolve_report' AND role_now<>'owner' THEN RETURN board09.failure('forbidden'); END IF;
 IF p_action IN ('moderate','review_target','managed') THEN
  IF role_now NOT IN ('owner','moderator') OR NOT coalesce(board09.allowed(p_actor,role_now),false)
    OR NOT EXISTS(SELECT FROM board09.rules_acceptances WHERE telegram_id=p_actor AND rules_version=1)
   THEN RETURN board09.failure('forbidden'); END IF;
  IF p_action='managed' THEN
   page_no:=greatest(0,least(100000,coalesce((p_input->>'page')::int,0)));
   RETURN jsonb_build_object('ok',true,'items',coalesce((SELECT jsonb_agg(x.item) FROM (
    SELECT board09.card(p_actor,b,v)||jsonb_build_object('review_version',b.review_version) AS item
    FROM board09.listings b JOIN board09.revisions v ON v.id=b.published_revision_id
    WHERE b.state=CASE WHEN p_input->>'hidden'='true' THEN 'hidden' ELSE 'published' END AND b.expires_at>now() AND v.state='approved'
    ORDER BY b.published_at DESC,b.id LIMIT 21 OFFSET page_no*20) x),'[]'));
  END IF;
  SELECT * INTO l FROM board09.listings WHERE id=(p_input->>'id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
  IF role_now='moderator' AND (l.author_id=p_actor OR EXISTS(SELECT FROM board09.seller_invites WHERE listing_id=l.id AND submitter_id=p_actor))
   THEN RETURN board09.failure('forbidden'); END IF;
  SELECT * INTO r FROM board09.revisions WHERE id=(p_input->>'revision_id')::uuid AND listing_id=l.id FOR UPDATE;
  IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
  IF decision IN ('approve','reject') AND r.state<>'pending' THEN RETURN board09.failure('processed'); END IF;
  IF decision IN ('hide','restore') AND (l.published_revision_id IS DISTINCT FROM r.id OR r.state<>'approved'
     OR l.review_version<>coalesce((p_input->>'review_version')::bigint,0)
     OR l.state<>CASE WHEN decision='hide' THEN 'published' ELSE 'hidden' END)
   THEN RETURN board09.failure('processed'); END IF;
  IF decision IN ('approve','restore') THEN
   IF r.contact_username IS NULL OR public.aoz_board_v09_role(l.author_id)='blocked'
     OR EXISTS(SELECT FROM board09.seller_invites i WHERE i.listing_id=l.id AND (i.accepted_at IS NULL OR i.seller_id IS DISTINCT FROM l.author_id))
    THEN RETURN board09.failure('contact_unavailable'); END IF;
   IF p_action='review_target' THEN RETURN jsonb_build_object('ok',true,'seller',l.author_id::text); END IF;
   IF p_input->>'verified_seller' IS DISTINCT FROM l.author_id::text THEN RETURN board09.failure('contact_unavailable'); END IF;
  END IF;
  IF p_action='review_target' THEN RETURN board09.failure('invalid'); END IF;
  IF decision='restore' THEN
   IF l.expires_at<=now() OR l.contact_revoked OR NOT EXISTS(SELECT FROM board09.categories WHERE game=r.game AND category=r.category AND enabled FOR SHARE)
    OR EXISTS(SELECT FROM board09.revisions WHERE listing_id=l.id AND state IN ('uploading','pending','awaiting_seller'))
    THEN RETURN board09.failure('state'); END IF;
   UPDATE board09.listings SET state='published',removed_at=NULL,updated_at=now() WHERE id=l.id;
   INSERT INTO board09.audit(actor_id,action,subject,outcome,revision_id) VALUES(p_actor,'moderate',l.id::text,'restore',r.id);
   result:='{"ok":true,"status":"published"}'::jsonb;
  ELSE
   result:=board09.aoz_board_v09(p_actor,p_username,p_action,p_input);
  END IF;
  IF result->>'ok'='true' THEN
   UPDATE board09.listings SET review_version=review_version+1 WHERE id=l.id;
   UPDATE public.aoz_board_v09_notices n SET data=data||'{"processed":true}'::jsonb,read_at=coalesce(read_at,now())
    WHERE kind='moderation_pending' AND listing_id=l.id AND NOT data?'processed'
    AND NOT EXISTS(SELECT FROM board09.revisions v WHERE v.id=(n.data->>'revision_id')::uuid AND v.state='pending');
  END IF;
  RETURN result;
 END IF;
 IF role_now='moderator' AND p_action IN ('detail','images') AND p_input->>'revision_id' IS NOT NULL
    AND NOT EXISTS(SELECT FROM board09.revisions v JOIN board09.listings b ON b.id=v.listing_id
     WHERE v.id=(p_input->>'revision_id')::uuid AND b.id=(p_input->>'id')::uuid AND
     (b.author_id=p_actor OR v.state='pending' OR (v.id=b.published_revision_id AND b.state IN ('published','hidden'))))
 THEN RETURN board09.failure('forbidden'); END IF;
 result:=board09.aoz_board_v09(p_actor,p_username,p_action,p_input);
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 IF p_action='access' AND role_now='member' AND result->>'allowed'='false' AND p_input->>'lang' IS NOT NULL THEN
  INSERT INTO board09.notice_languages(telegram_id,lang) VALUES(p_actor,p_input->>'lang')
   ON CONFLICT(telegram_id) DO UPDATE SET lang=excluded.lang WHERE board09.notice_languages.lang<>excluded.lang;
 END IF;
 IF p_action='access' THEN RETURN result||'{"review_team":true}'::jsonb; END IF;
 IF p_action='detail' AND role_now='moderator' THEN RETURN result #- '{listing,author_id}'; END IF;
 IF p_action='admin' THEN
  IF role_now='moderator' THEN
   RETURN jsonb_build_object('ok',true,'categories',result->'categories','moderation_alerts',result->'moderation_alerts',
    'pending',coalesce((SELECT jsonb_agg(x-'author_id') FROM jsonb_array_elements(result->'pending') x),'[]'));
  END IF;
  RETURN result||jsonb_build_object('team',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.telegram_id::text,
    'alerts',board09.moderator_alert_enabled(m.telegram_id),'delivery',coalesce(q.state,'unknown')))
    FROM board09.members m LEFT JOIN LATERAL (
      SELECT CASE WHEN o.state='failed' AND o.last_error IN ('bot_unavailable','telegram_400','telegram_403')
        THEN 'bot_unavailable' ELSE o.state END AS state FROM board09.telegram_outbox o JOIN public.aoz_board_v09_notices n ON n.id=o.notice_id
      WHERE o.recipient_id=m.telegram_id AND o.kind='moderator_assigned' AND NOT n.data?'inactive' ORDER BY o.updated_at DESC LIMIT 1
    ) q ON true WHERE m.role='moderator'),'[]'),
    'history',coalesce((SELECT jsonb_agg(to_jsonb(h)) FROM (
      SELECT actor_id::text,created_at,subject,outcome,review_reason FROM board09.audit
      WHERE action IN ('moderate','set_user') ORDER BY created_at DESC LIMIT 30) h),'[]'));
 END IF;
 RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR check_violation THEN RETURN board09.failure('invalid');
END $$;
REVOKE ALL ON FUNCTION public.aoz_board_v09(bigint,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09(bigint,text,text,jsonb) TO service_role;

-- Store the existing mutation's audit row once, with the exact revision and reason.
DO $$
DECLARE f text:=pg_get_functiondef('board09.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure);
BEGIN
 IF position('board09.audit(actor_id,action,subject,outcome)'||chr(10)||'        VALUES' in f)=0 OR position('p_input->>''decision''));' in f)=0 THEN RAISE EXCEPTION 'Check board audit implementation'; END IF;
 EXECUTE replace(replace(f,'board09.audit(actor_id,action,subject,outcome)'||chr(10)||'        VALUES',
  'board09.audit(actor_id,action,subject,outcome,revision_id,review_reason) VALUES'),
  'p_input->>''decision''));','p_input->>''decision''),(p_input->>''revision_id'')::uuid,left(p_input->>''reason'',500));');
END $$;

CREATE FUNCTION public.aoz_board_telegram_dispatch(p_key text,p_action text,p_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE valid_job boolean;
BEGIN
 IF p_key IS NULL OR NOT EXISTS(SELECT FROM board09.telegram_dispatch_config WHERE singleton AND secret=p_key AND enabled)
  THEN RETURN board09.failure('forbidden'); END IF;
 IF p_action='authorize' THEN
  SELECT CASE WHEN q.kind='moderator_assigned' THEN public.aoz_board_v09_role(q.recipient_id)='moderator' AND NOT n.data?'inactive'
   WHEN q.kind='moderation_pending' THEN board09.moderator_alert_enabled(q.recipient_id) AND NOT n.data?'inactive'
    AND EXISTS(SELECT FROM board09.revisions v WHERE v.id=(n.data->>'revision_id')::uuid AND v.state='pending')
   ELSE true END INTO valid_job
   FROM board09.telegram_outbox q JOIN public.aoz_board_v09_notices n ON n.id=q.notice_id
   WHERE q.notice_id=(p_input->>'id')::uuid AND q.lease_id=(p_input->>'lease')::uuid AND q.state='sending' AND q.lease_until>now();
  RETURN jsonb_build_object('ok',true,'active',coalesce(valid_job,false));
 END IF;
 RETURN board09.aoz_board_telegram_dispatch(p_key,p_action,p_input);
END $$;
REVOKE ALL ON FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb) TO service_role;
COMMIT;
