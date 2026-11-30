BEGIN;
CREATE TABLE board09.notice_languages (telegram_id bigint PRIMARY KEY CHECK(telegram_id>0),lang text NOT NULL CHECK(lang IN ('ru','en','es','vi','ar','zh','hr','it')));
ALTER TABLE board09.notice_languages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.notice_languages FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON board09.notice_languages TO service_role;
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
  UPDATE board09.revisions SET state='superseded',updated_at=now()
  WHERE board09.revisions.listing_id=l.id AND state='pending';
  UPDATE board09.revisions SET state='pending',updated_at=now() WHERE id=r.id;
  UPDATE board09.listings SET updated_at=now(),contact_revoked=(contact_revoked OR r.contact_username IS NULL) WHERE id=l.id;
  RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status','pending');
END;
$function$
;
CREATE OR REPLACE FUNCTION public.aoz_board_v09(p_actor bigint, p_username text, p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  actor_role text;
  allowed boolean;
  cfg board09.settings%ROWTYPE;
  target_id bigint;
  new_role text;
  result jsonb;
  changed boolean;
BEGIN
  IF p_actor IS NULL OR p_actor<=0 OR p_action IS NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object'
  THEN RETURN board09.failure('invalid'); END IF;
  actor_role := public.aoz_board_v09_role(p_actor);
  SELECT * INTO cfg FROM board09.settings WHERE singleton;
  allowed := coalesce(board09.allowed(p_actor,actor_role),false);
  IF (allowed OR actor_role='owner') AND p_input->>'lang' IN ('ru','en','es','vi','ar','zh','hr','it') THEN
    INSERT INTO board09.notice_languages(telegram_id,lang) VALUES(p_actor,p_input->>'lang')
    ON CONFLICT(telegram_id) DO UPDATE SET lang=EXCLUDED.lang WHERE board09.notice_languages.lang IS DISTINCT FROM EXCLUDED.lang;
  END IF;
  IF p_action='access' THEN
    RETURN jsonb_build_object('ok',true,'api',9,'allowed',(allowed OR actor_role='owner'),
      'role',actor_role,
      'settings',jsonb_build_object('enabled',cfg.enabled,'public_enabled',cfg.public_enabled),
      'categories',CASE WHEN allowed OR actor_role='owner' THEN board09.categories_json() ELSE '[]'::jsonb END);
  END IF;

  IF p_action='set_settings' THEN
    IF actor_role<>'owner' THEN RETURN board09.failure('forbidden'); END IF;
    IF (p_input ? 'enabled' AND jsonb_typeof(p_input->'enabled') IS DISTINCT FROM 'boolean')
      OR (p_input ? 'public_enabled' AND jsonb_typeof(p_input->'public_enabled') IS DISTINCT FROM 'boolean')
      OR NOT (p_input ? 'enabled' OR p_input ? 'public_enabled')
    THEN RETURN board09.failure('invalid'); END IF;
    SELECT * INTO cfg FROM board09.settings WHERE singleton FOR UPDATE;
    cfg.enabled := coalesce((p_input->>'enabled')::boolean,cfg.enabled);
    cfg.public_enabled := cfg.enabled AND coalesce((p_input->>'public_enabled')::boolean,cfg.public_enabled);
    IF cfg.public_enabled THEN RETURN board09.failure('restricted_category'); END IF;
    UPDATE board09.settings SET enabled=cfg.enabled,public_enabled=cfg.public_enabled WHERE singleton;
    result := jsonb_build_object('enabled',cfg.enabled,'public_enabled',cfg.public_enabled);
    INSERT INTO board09.audit(actor_id,action,subject,outcome) VALUES (p_actor,p_action,'access',result::text);
    RETURN jsonb_build_object('ok',true,'settings',result);
  END IF;

  IF p_action='set_category' THEN
    IF actor_role<>'owner' THEN RETURN board09.failure('forbidden'); END IF;
    IF jsonb_typeof(p_input->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN board09.failure('invalid'); END IF;
    changed := (p_input->>'enabled')::boolean;
    IF (p_input->>'game'='global' OR p_input->>'category' NOT IN ('account_sale','account_buy','rss_sale','rss_buy')) AND changed
      THEN RETURN board09.failure('restricted_category'); END IF;
    UPDATE board09.categories SET enabled=changed WHERE game=p_input->>'game' AND category=p_input->>'category';
    IF NOT FOUND THEN RETURN board09.failure('invalid'); END IF;
    INSERT INTO board09.audit(actor_id,action,subject,outcome)
    VALUES (p_actor,p_action,(p_input->>'game')||'/'||(p_input->>'category'),changed::text);
    RETURN jsonb_build_object('ok',true,'categories',board09.categories_json());
  END IF;

  IF p_action='admin' THEN
    IF actor_role='owner' OR allowed AND actor_role='moderator' THEN RETURN board09.admin_data(p_actor,actor_role); END IF;
    RETURN board09.failure('forbidden');
  END IF;

  IF p_action='set_user' THEN
    IF actor_role<>'owner' AND (NOT allowed OR actor_role<>'moderator') THEN RETURN board09.failure('forbidden'); END IF;
    target_id := (p_input->>'telegram_id')::bigint;
    new_role := p_input->>'role';
    IF target_id IS NULL OR target_id<=0 OR new_role IS NULL OR new_role NOT IN ('tester','moderator','blocked','member')
    THEN RETURN board09.failure('invalid'); END IF;
    PERFORM pg_advisory_xact_lock(90411,hashint8(target_id));
    IF target_id=p_actor OR public.aoz_board_v09_role(target_id)='owner' OR
      (actor_role='moderator' AND (
        new_role<>'blocked' OR public.aoz_board_v09_role(target_id) NOT IN ('member','tester','blocked')
      ))
    THEN RETURN board09.failure('forbidden'); END IF;
    IF new_role='member' THEN
      DELETE FROM board09.members WHERE telegram_id=target_id;
    ELSE
      INSERT INTO board09.members(telegram_id,role) VALUES (target_id,new_role)
      ON CONFLICT (telegram_id) DO UPDATE SET role=EXCLUDED.role,updated_at=now();
    END IF;
    INSERT INTO board09.audit(actor_id,action,subject,outcome) VALUES (p_actor,p_action,target_id::text,new_role);
    RETURN '{"ok":true}'::jsonb;
  END IF;

  IF p_action IN ('notifications','read_notifications') AND (allowed OR actor_role='owner') THEN
    IF p_action='read_notifications' THEN
      UPDATE public.aoz_board_v09_notices SET read_at=now()
        WHERE read_at IS NULL AND (recipient_id=p_actor OR recipient_id IS NULL AND actor_role='owner')
          AND (NOT (p_input ? 'id') OR id=(p_input->>'id')::uuid);
      RETURN '{"ok":true}'::jsonb;
    END IF;
    RETURN (SELECT jsonb_build_object('ok',true,'notifications',
      coalesce(jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'listing_id',n.listing_id,'data',n.data,
        'created_at',n.created_at,'read_at',n.read_at) ORDER BY n.created_at DESC,n.id DESC),'[]'))
      FROM (SELECT * FROM public.aoz_board_v09_notices
        WHERE recipient_id=p_actor OR recipient_id IS NULL AND actor_role='owner'
        ORDER BY created_at DESC,id DESC LIMIT 30) AS n);
  END IF;

  IF NOT allowed THEN RETURN board09.failure(CASE WHEN actor_role='blocked' THEN 'blocked' ELSE 'disabled' END); END IF;

  CASE
    WHEN p_action='categories' THEN RETURN jsonb_build_object('ok',true,'categories',board09.categories_json());
    WHEN p_action='list' THEN RETURN board09.feed(p_actor,p_input);
    WHEN p_action='mine' THEN RETURN board09.mine(p_actor,p_input);
    WHEN p_action IN ('detail','contact','images') THEN
      IF p_action='contact' THEN
        PERFORM pg_advisory_xact_lock(90412,hashint8(p_actor));
        IF (SELECT count(*) FROM board09.contact_access WHERE actor_id=p_actor AND created_at>now()-interval '1 hour')>=30
        THEN RETURN board09.failure('rate'); END IF;
        result := board09.read_listing(p_actor,actor_role,p_action,p_input);
        IF result->>'ok'='true' THEN
          INSERT INTO board09.contact_access(actor_id) VALUES (p_actor);
        END IF;
        RETURN result;
      END IF;
      RETURN board09.read_listing(p_actor,actor_role,p_action,p_input);
    WHEN p_action IN ('create','edit','renew') THEN RETURN board09.stage(p_actor,p_username,p_action,p_input);
    WHEN p_action IN ('delete','close','report','block','moderate','resolve_report','finalize_upload','abort_upload') THEN
      result := board09.mutation(p_actor,actor_role,p_action,p_input);
      IF p_action IN ('moderate','resolve_report') AND result->>'ok'='true' THEN
        INSERT INTO board09.audit(actor_id,action,subject,outcome)
        VALUES (p_actor,p_action,coalesce(p_input->>'report_id',p_input->>'id'),coalesce(p_input->>'status',p_input->>'decision'));
      END IF;
      RETURN result;
    WHEN p_action='blocks' THEN
      RETURN (SELECT jsonb_build_object('ok',true,'blocks',coalesce(jsonb_agg(b.seller_id::text ORDER BY b.seller_id),'[]'))
        FROM (SELECT seller_id FROM board09.blocks WHERE viewer_id=p_actor ORDER BY seller_id LIMIT 100) AS b);
    ELSE RETURN board09.failure('invalid');
  END CASE;
EXCEPTION
  WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR
    numeric_value_out_of_range OR check_violation OR string_data_right_truncation THEN
    RETURN board09.failure('invalid');
END;
$function$
;
CREATE OR REPLACE FUNCTION board09.enqueue_telegram_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r board09.revisions%ROWTYPE;
BEGIN
 IF NEW.recipient_id IS NULL OR NEW.listing_id IS NULL OR NEW.kind NOT IN ('approved','rejected','expired','hidden') THEN RETURN NEW; END IF;
 SELECT v.* INTO r FROM board09.revisions v JOIN board09.listings l ON l.id=v.listing_id
 WHERE l.id=NEW.listing_id AND v.id=coalesce((NEW.data->>'revision_id')::uuid,l.published_revision_id);
 INSERT INTO board09.telegram_outbox(notice_id,recipient_id,kind,listing_id,lang,title,reason)
 VALUES(NEW.id,NEW.recipient_id,NEW.kind,NEW.listing_id,coalesce((SELECT lang FROM board09.notice_languages WHERE telegram_id=NEW.recipient_id),r.source_lang,'en'),coalesce(r.title,''),left(NEW.data->>'reason',500))
 ON CONFLICT(notice_id) DO NOTHING;
 RETURN NEW;
END $function$
;
COMMIT;
