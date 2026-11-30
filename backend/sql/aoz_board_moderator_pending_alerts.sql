BEGIN;
CREATE TABLE board09.moderator_alert_preferences(telegram_id bigint PRIMARY KEY CHECK(telegram_id>0),enabled boolean NOT NULL DEFAULT true);
ALTER TABLE board09.moderator_alert_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.moderator_alert_preferences FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON board09.moderator_alert_preferences TO service_role;
ALTER TABLE public.aoz_board_v09_notices DROP CONSTRAINT aoz_board_v09_notices_kind_check;
ALTER TABLE public.aoz_board_v09_notices ADD CONSTRAINT aoz_board_v09_notices_kind_check CHECK(kind IN ('approved','rejected','hidden','expired','report_resolved','translation_quota','moderation_pending'));
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT telegram_outbox_kind_check;
ALTER TABLE board09.telegram_outbox ADD CONSTRAINT telegram_outbox_kind_check CHECK(kind IN ('approved','rejected','expired','hidden','moderation_pending'));
CREATE UNIQUE INDEX board09_pending_moderation_unique ON public.aoz_board_v09_notices(recipient_id,(data->>'revision_id')) WHERE kind='moderation_pending';
CREATE FUNCTION board09.moderator_alert_enabled(p_actor bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT coalesce((SELECT enabled FROM board09.moderator_alert_preferences WHERE telegram_id=p_actor),true)
 AND EXISTS(SELECT 1 FROM board09.settings WHERE singleton AND enabled)
 AND (public.aoz_board_v09_role(p_actor)='owner' OR (public.aoz_board_v09_role(p_actor)='moderator' AND coalesce(board09.allowed(p_actor,'moderator'),false)));
$$;
REVOKE ALL ON FUNCTION board09.moderator_alert_enabled(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09.moderator_alert_enabled(bigint) TO service_role;
CREATE OR REPLACE FUNCTION board09.enqueue_telegram_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r board09.revisions%ROWTYPE;
BEGIN
 IF NEW.recipient_id IS NULL OR NEW.listing_id IS NULL OR NEW.kind NOT IN ('approved','rejected','expired','hidden','moderation_pending') THEN RETURN NEW; END IF;
 SELECT v.* INTO r FROM board09.revisions v JOIN board09.listings l ON l.id=v.listing_id
 WHERE l.id=NEW.listing_id AND v.id=coalesce((NEW.data->>'revision_id')::uuid,l.published_revision_id);
 INSERT INTO board09.telegram_outbox(notice_id,recipient_id,kind,listing_id,lang,title,reason)
 VALUES(NEW.id,NEW.recipient_id,NEW.kind,NEW.listing_id,coalesce((SELECT lang FROM board09.notice_languages WHERE telegram_id=NEW.recipient_id),CASE WHEN NEW.kind='moderation_pending' THEN 'ru' ELSE r.source_lang END,'en'),coalesce(r.title,''),left(NEW.data->>'reason',500))
 ON CONFLICT(notice_id) DO NOTHING;
 RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION board09.admin_data(p_actor bigint, p_role text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object('ok',true,
    'settings',(SELECT jsonb_build_object('enabled',s.enabled,'public_enabled',s.public_enabled) FROM board09.settings AS s),
    'categories',board09.categories_json(),
    'moderation_alerts',coalesce((SELECT enabled FROM board09.moderator_alert_preferences WHERE telegram_id=p_actor),true),
    'members',CASE WHEN p_role='owner' THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('telegram_id',m.telegram_id::text,'role',m.role,'updated_at',m.updated_at)
        ORDER BY m.updated_at DESC,m.telegram_id)
      FROM (SELECT * FROM board09.members ORDER BY updated_at DESC,telegram_id LIMIT 50) AS m
    ),'[]') ELSE '[]'::jsonb END,
    'reports',coalesce((
      SELECT jsonb_agg(report ORDER BY created_at,id) FROM (
        SELECT rp.id,rp.created_at,jsonb_build_object('id',rp.id,'listing_id',rp.listing_id,'revision_id',rp.revision_id,
          'reporter_id',rp.reporter_id::text,'reason',rp.reason,'note',rp.note,'status',rp.status,'created_at',rp.created_at,
          'listing',board09.card(p_actor,l,r)||jsonb_build_object('author_id',l.author_id::text)) AS report
        FROM board09.reports AS rp JOIN board09.listings AS l ON l.id=rp.listing_id
        JOIN board09.revisions AS r ON r.id=rp.revision_id
        WHERE rp.status='open' ORDER BY rp.created_at,rp.id LIMIT 30
      ) AS reports
    ),'[]'),
    'pending',coalesce((
      SELECT jsonb_agg(card ORDER BY created_at,id) FROM (
        SELECT r.id,r.created_at,board09.card(p_actor,l,r)||jsonb_build_object('author_id',l.author_id::text) AS card
        FROM board09.revisions AS r JOIN board09.listings AS l ON l.id=r.listing_id
        WHERE r.state='pending' AND l.state<>'deleted'
        ORDER BY r.created_at,r.id LIMIT 30
      ) AS revisions
    ),'[]'),
    'stats',jsonb_build_object(
      'published',(SELECT count(*) FROM board09.listings AS l JOIN board09.revisions AS r ON r.id=l.published_revision_id
        WHERE l.state='published' AND l.expires_at>now() AND board09.can_see(p_actor,l,r)),
      'pending',(SELECT count(*) FROM board09.revisions WHERE state='pending'),
      'reports',(SELECT count(*) FROM board09.reports WHERE status='open'),
      'blocked',(SELECT count(*) FROM board09.members WHERE role='blocked'),
      'media_cleanup',(SELECT count(*) FROM board09.cleanup)
    ));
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
  current_rules_version constant integer := 1;
  accepted boolean;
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
  SELECT EXISTS(SELECT 1 FROM board09.rules_acceptances a WHERE a.telegram_id=p_actor AND a.rules_version=current_rules_version) INTO accepted;
  IF p_action='access' THEN
    RETURN jsonb_build_object('ok',true,'api',9,'allowed',(allowed OR actor_role='owner'),
      'role',actor_role,'rules_version',current_rules_version,'rules_accepted',accepted,
      'settings',jsonb_build_object('enabled',cfg.enabled,'public_enabled',cfg.public_enabled),
      'categories',CASE WHEN (allowed OR actor_role='owner') AND accepted THEN board09.categories_json() ELSE '[]'::jsonb END);
  END IF;

  IF p_action='accept_rules' THEN
    IF NOT (allowed OR actor_role='owner') THEN RETURN board09.failure('forbidden'); END IF;
    IF p_input->'rules_version' IS DISTINCT FROM to_jsonb(current_rules_version) THEN RETURN board09.failure('rules_required'); END IF;
    INSERT INTO board09.rules_acceptances(telegram_id,rules_version) VALUES(p_actor,current_rules_version) ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object('ok',true,'rules_accepted',true,'rules_version',current_rules_version,'categories',board09.categories_json());
  END IF;
  IF (allowed OR actor_role='owner') AND NOT accepted THEN RETURN board09.failure('rules_required'); END IF;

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

  IF p_action='moderation_alerts' THEN
    IF NOT (actor_role='owner' OR allowed AND actor_role='moderator') THEN RETURN board09.failure('forbidden'); END IF;
    IF jsonb_typeof(p_input->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN board09.failure('invalid'); END IF;
    INSERT INTO board09.moderator_alert_preferences(telegram_id,enabled) VALUES(p_actor,(p_input->>'enabled')::boolean)
    ON CONFLICT(telegram_id) DO UPDATE SET enabled=EXCLUDED.enabled;
    IF NOT (p_input->>'enabled')::boolean THEN
      UPDATE board09.telegram_outbox SET state='failed',last_error='moderator_opt_out',updated_at=now()
      WHERE recipient_id=p_actor AND kind='moderation_pending' AND state='queued';
    END IF;
    RETURN jsonb_build_object('ok',true,'moderation_alerts',(p_input->>'enabled')::boolean);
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
CREATE OR REPLACE FUNCTION public.aoz_board_telegram_dispatch(p_key text, p_action text, p_input jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE item board09.telegram_outbox%ROWTYPE; lease uuid; outcome text; delay_seconds int; msg_id bigint;
BEGIN
 IF p_key IS NULL OR NOT EXISTS(SELECT 1 FROM board09.telegram_dispatch_config WHERE singleton AND secret=p_key AND enabled) THEN RETURN jsonb_build_object('ok',false,'error','forbidden'); END IF;
 IF p_action='claim' THEN
  UPDATE board09.telegram_outbox SET state='uncertain',last_error='lease_expired',lease_id=NULL,lease_until=NULL,updated_at=now() WHERE state='sending' AND lease_until<=now();
  UPDATE board09.telegram_outbox q SET state='failed',last_error='moderation_no_longer_needed',updated_at=now()
  WHERE q.kind='moderation_pending' AND q.state='queued' AND (
   NOT board09.moderator_alert_enabled(q.recipient_id) OR NOT EXISTS(
    SELECT 1 FROM public.aoz_board_v09_notices n JOIN board09.revisions r ON r.id=(n.data->>'revision_id')::uuid
    JOIN board09.listings l ON l.id=r.listing_id WHERE n.id=q.notice_id AND r.state='pending' AND l.state<>'deleted'
   ));
  SELECT * INTO item FROM board09.telegram_outbox WHERE state='queued' AND next_at<=now() AND attempts<5 ORDER BY next_at,notice_id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',true,'job',NULL); END IF;
  lease:=gen_random_uuid();
  UPDATE board09.telegram_outbox SET state='sending',attempts=attempts+1,lease_id=lease,lease_until=now()+interval '2 minutes',updated_at=now() WHERE notice_id=item.notice_id;
  RETURN jsonb_build_object('ok',true,'job',jsonb_build_object('id',item.notice_id,'lease',lease,'recipient',item.recipient_id::text,'kind',item.kind,'listing',item.listing_id,'lang',item.lang,'title',item.title,'reason',item.reason));
 ELSIF p_action='finish' THEN
  lease:=(p_input->>'lease')::uuid;
  outcome:=p_input->>'outcome';
  IF outcome NOT IN ('sent','retry','failed','uncertain') OR outcome IS NULL THEN RETURN jsonb_build_object('ok',false,'error','invalid'); END IF;
  SELECT * INTO item FROM board09.telegram_outbox WHERE notice_id=(p_input->>'id')::uuid AND state='sending' AND lease_id=lease FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','stale'); END IF;
  IF outcome='sent' THEN msg_id:=(p_input->>'message_id')::bigint; IF msg_id IS NULL OR msg_id<=0 THEN RETURN jsonb_build_object('ok',false,'error','invalid'); END IF; END IF;
  IF outcome='retry' THEN delay_seconds:=greatest(5,least(86400,coalesce((p_input->>'retry_after')::int,60))); END IF;
  UPDATE board09.telegram_outbox SET state=CASE WHEN outcome='retry' AND attempts<5 THEN 'queued' WHEN outcome='retry' THEN 'failed' ELSE outcome END,
   next_at=CASE WHEN outcome='retry' THEN now()+make_interval(secs=>delay_seconds) ELSE next_at END,
   telegram_message_id=msg_id,last_error=CASE WHEN outcome='sent' THEN NULL ELSE left(coalesce(p_input->>'error',outcome),64) END,lease_id=NULL,lease_until=NULL,updated_at=now()
   WHERE notice_id=item.notice_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 RETURN jsonb_build_object('ok',false,'error','invalid');
END $function$
;
CREATE FUNCTION board09.notify_pending_revision() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
 IF NEW.state<>'pending' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.state='pending' THEN RETURN NEW; END IF; END IF;
 INSERT INTO public.aoz_board_v09_notices(recipient_id,kind,listing_id,data)
 SELECT a.telegram_id,'moderation_pending',NEW.listing_id,jsonb_build_object('revision_id',NEW.id)
 FROM (SELECT telegram_id::bigint FROM public.aoz_notification_owner WHERE singleton AND admin_enabled UNION SELECT telegram_id FROM board09.members WHERE role='moderator') a
 WHERE board09.moderator_alert_enabled(a.telegram_id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION board09.notify_pending_revision() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09.notify_pending_revision() TO service_role;
CREATE TRIGGER board09_pending_revision_alert AFTER INSERT OR UPDATE OF state ON board09.revisions FOR EACH ROW EXECUTE FUNCTION board09.notify_pending_revision();
COMMIT;