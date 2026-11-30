BEGIN;
CREATE TABLE board09.rules_acceptances (
 telegram_id bigint NOT NULL CHECK(telegram_id>0),
 rules_version integer NOT NULL CHECK(rules_version>0),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(telegram_id,rules_version)
);
ALTER TABLE board09.rules_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.rules_acceptances FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON board09.rules_acceptances TO service_role;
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
COMMIT;