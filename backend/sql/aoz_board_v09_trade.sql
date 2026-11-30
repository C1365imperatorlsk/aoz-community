BEGIN;
SET LOCAL lock_timeout='5s';
-- Trade-only owner pilot. Legacy categories remain in the database, disabled.
ALTER TABLE board09.categories DROP CONSTRAINT categories_category_check;
ALTER TABLE board09.categories ADD CONSTRAINT categories_category_check CHECK(category IN ('alliance_recruitment','looking_for_alliance','other','account_sale','account_buy','rss_sale','rss_buy'));
UPDATE board09.categories SET enabled=false;
INSERT INTO board09.categories(game,category,enabled) SELECT g,c,false FROM unnest(ARRAY['global','v1','v3']) AS g CROSS JOIN unnest(ARRAY['account_buy','rss_sale','rss_buy']) AS c ON CONFLICT DO NOTHING;
ALTER TABLE board09.categories ADD CONSTRAINT board09_trade_category_pilot CHECK(NOT enabled OR (game IN ('v1','v3') AND category IN ('account_sale','account_buy','rss_sale','rss_buy')));
ALTER TABLE board09.settings ADD CONSTRAINT board09_trade_private_only CHECK(NOT public_enabled);
ALTER TABLE board09.revisions ADD COLUMN resource_type text CHECK(resource_type IN ('food','oil','steel','minerals','mixed')), ADD COLUMN resource_amount bigint CHECK(resource_amount BETWEEN 1 AND 999999999999);
ALTER TABLE board09.revisions ADD CONSTRAINT board09_rss_fields CHECK((category IN ('rss_sale','rss_buy') AND resource_type IS NOT NULL AND resource_amount IS NOT NULL AND city_level IS NULL AND power IS NULL) OR (category NOT IN ('rss_sale','rss_buy') AND resource_type IS NULL AND resource_amount IS NULL));
CREATE OR REPLACE FUNCTION board09.categories_json()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'game',c.game,'category',c.category,'enabled',c.enabled,
    'restricted',c.game = 'global'
  ) ORDER BY c.game,c.category), '[]') FROM board09.categories AS c WHERE c.category IN ('account_sale','account_buy','rss_sale','rss_buy');
$$;

CREATE OR REPLACE FUNCTION board09.card(p_actor bigint, p_listing board09.listings, p_revision board09.revisions)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id',p_listing.id,'revision_id',p_revision.id,'game',p_revision.game,'category',p_revision.category,
    'world',p_revision.world,'title',p_revision.title,'description',p_revision.description,
    'source_lang',p_revision.source_lang,'contact',p_revision.contact_username IS NOT NULL AND
      (p_revision.id IS DISTINCT FROM p_listing.published_revision_id OR NOT p_listing.contact_revoked),
    'city_level',p_revision.city_level,'power',p_revision.power,'resource_type',p_revision.resource_type,'resource_amount',p_revision.resource_amount,'price',p_revision.price,'currency',p_revision.currency,
    'image_count',cardinality(p_revision.image_paths),'created_at',p_listing.created_at,
    'published_at',p_listing.published_at,'expires_at',p_listing.expires_at,'own',p_listing.author_id = p_actor,
    'status',CASE WHEN p_revision.id = p_listing.published_revision_id THEN
      CASE WHEN p_listing.state = 'published' AND p_listing.expires_at <= now()
        THEN 'expired' ELSE p_listing.state END
      ELSE p_revision.state END
  );
$$;

CREATE OR REPLACE FUNCTION board09.stage(p_actor bigint, p_username text, p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  l board09.listings%ROWTYPE;
  r board09.revisions%ROWTYPE;
  base board09.revisions%ROWTYPE;
  entry jsonb := p_input->'listing';
  request uuid := (p_input->>'request_id')::uuid;
  listing_id uuid := (p_input->>'id')::uuid;
  new_revision uuid := gen_random_uuid();
  images integer := coalesce((p_input->>'image_count')::integer,0);
  keep boolean := coalesce((p_input->>'keep_images')::boolean,false);
  uploads text[] := '{}';
  paths text[] := '{}';
  game_code text;
  category_code text;
  world_name text;
  listing_title text;
  listing_description text;
  listing_language text;
  listing_level int;
  resource_kind text;
  resource_amount bigint;
  listing_power bigint;
  listing_price numeric;
  listing_currency text;
  username text;
  category_enabled boolean;
BEGIN
  IF request IS NULL OR images NOT BETWEEN 0 AND 5 OR (keep AND images <> 0)
    OR (p_action = 'create' AND (listing_id IS NOT NULL OR keep))
    OR (p_action <> 'create' AND listing_id IS NULL)
  THEN RETURN board09.failure('invalid'); END IF;
  IF p_input ? 'image_digests' AND (
    jsonb_typeof(p_input->'image_digests') IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_input->'image_digests') <> images
    OR EXISTS (
      SELECT FROM jsonb_array_elements_text(p_input->'image_digests') AS h(value)
      WHERE h.value IS NULL OR h.value !~ '^[0-9a-f]{64}$'
    )
  ) THEN RETURN board09.failure('invalid'); END IF;

  -- Serialize quotas and request keys across this seller's devices.
  PERFORM pg_advisory_xact_lock(90409, hashint8(p_actor));
  SELECT revision.* INTO r FROM board09.requests AS k JOIN board09.revisions AS revision ON revision.id=k.revision_id
  WHERE k.author_id=p_actor AND k.request_id=request;
  IF FOUND THEN
    IF r.intent <> p_action OR r.request_input <> p_input THEN RETURN board09.failure('conflict'); END IF;
    IF r.state = 'cancelled' THEN RETURN board09.failure('state'); END IF;
    RETURN jsonb_build_object('ok',true,'id',r.listing_id,'revision_id',r.id,'status',r.state,
      'paths',CASE WHEN r.state='uploading' THEN r.upload_paths ELSE '{}'::text[] END);
  END IF;

  IF (
    SELECT count(*) FROM board09.requests AS k JOIN board09.revisions AS recent ON recent.id=k.revision_id
    WHERE k.author_id=p_actor AND recent.created_at>now()-interval '1 day'
  ) >= 10 THEN RETURN board09.failure('quota'); END IF;

  IF p_action = 'create' THEN
    IF (
      SELECT count(*) FROM board09.listings AS x
      WHERE x.author_id=p_actor AND (
        (x.state='published' AND x.expires_at>now()) OR
        (x.state NOT IN ('closed','hidden','deleted') AND EXISTS (
          SELECT FROM board09.revisions AS candidate WHERE candidate.listing_id=x.id AND candidate.state IN ('uploading','pending')
        ))
      )
    ) >= 20 THEN RETURN board09.failure('quota'); END IF;
  ELSE
    SELECT * INTO l FROM board09.listings WHERE id=listing_id AND author_id=p_actor AND state <> 'deleted' FOR UPDATE;
    IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
    IF EXISTS (SELECT FROM board09.revisions WHERE board09.revisions.listing_id=l.id AND state='uploading')
    THEN RETURN board09.failure('pending_upload'); END IF;
    IF p_action='edit' AND (l.state IN ('closed','hidden','expired') OR l.expires_at<=now())
    THEN RETURN board09.failure('state'); END IF;
    IF p_action='renew' AND l.published_revision_id IS NULL THEN RETURN board09.failure('state'); END IF;
    IF p_action='renew' AND (l.state <> 'published' OR l.expires_at<=now()) AND (
      SELECT count(*) FROM board09.listings AS x WHERE x.author_id=p_actor AND x.id<>l.id AND (
        (x.state='published' AND x.expires_at>now()) OR
        (x.state<>'deleted' AND EXISTS (
          SELECT FROM board09.revisions AS candidate WHERE candidate.listing_id=x.id AND candidate.state IN ('uploading','pending')
        ))
      )
    ) >= 20 THEN RETURN board09.failure('quota'); END IF;
    IF p_action='renew' THEN
      SELECT * INTO base FROM board09.revisions WHERE id=l.published_revision_id;
    ELSE
      SELECT * INTO base FROM board09.revisions WHERE board09.revisions.listing_id=l.id AND state IN ('pending','rejected','approved')
      ORDER BY created_at DESC,id DESC LIMIT 1;
    END IF;
  END IF;

  IF entry IS NULL AND p_action='renew' THEN
    entry := jsonb_build_object('game',base.game,'category',base.category,'world',base.world,
      'title',base.title,'description',base.description,'source_lang',base.source_lang,
      'city_level',base.city_level,'power',base.power,'resource_type',base.resource_type,'resource_amount',base.resource_amount,'price',base.price,'currency',base.currency,
      'contact',base.contact_username IS NOT NULL AND NOT l.contact_revoked);
  END IF;
  IF jsonb_typeof(entry) IS DISTINCT FROM 'object' THEN RETURN board09.failure('invalid'); END IF;

  game_code := entry->>'game';
  category_code := entry->>'category';
  world_name := btrim(entry->>'world');
  listing_title := btrim(entry->>'title');
  listing_description := btrim(entry->>'description');
  listing_language := entry->>'source_lang';
  listing_level := (entry->>'city_level')::integer;
  listing_power := (entry->>'power')::bigint;
  resource_kind := nullif(entry->>'resource_type','');
  resource_amount := (entry->>'resource_amount')::bigint;
  listing_price := (entry->>'price')::numeric;
  listing_currency := nullif(entry->>'currency','');
  IF coalesce((entry->>'contact')::boolean,false) THEN
    username := p_username;
    IF username IS NULL OR username !~ '^[A-Za-z0-9_]{5,32}$' THEN RETURN board09.failure('contact_unavailable'); END IF;
  END IF;
  IF world_name IS NULL OR length(world_name) NOT BETWEEN 1 AND 32
    OR listing_title IS NULL OR length(listing_title) NOT BETWEEN 1 AND 100
    OR listing_description IS NULL OR length(listing_description) NOT BETWEEN 1 AND 1500
    OR (listing_title||' '||listing_description) ~* '(https?://|www\.|telegram\.me/|t\.me/|tg://)'
    OR listing_language IS NULL OR listing_language NOT IN ('ru','en','es','vi','ar','zh','hr','it')
    OR (listing_level IS NOT NULL AND listing_level NOT BETWEEN 1 AND 99)
    OR (listing_power IS NOT NULL AND listing_power NOT BETWEEN 0 AND 999999999999)
    OR (listing_price IS NOT NULL AND (listing_price NOT BETWEEN 0 AND 9999999999.99 OR scale(listing_price)>2))
    OR (listing_currency IS NOT NULL AND listing_currency NOT IN ('USD','EUR','RUB','CNY','VND'))
    OR ((listing_price IS NULL) <> (listing_currency IS NULL))
  THEN RETURN board09.failure('invalid'); END IF;
  IF game_code='global' OR category_code NOT IN ('account_sale','account_buy','rss_sale','rss_buy') THEN RETURN board09.failure('restricted_category'); END IF;
  IF category_code IN ('rss_sale','rss_buy') THEN
    IF resource_kind IS NULL OR resource_kind NOT IN ('food','oil','steel','minerals','mixed') OR resource_amount IS NULL OR resource_amount NOT BETWEEN 1 AND 999999999999 OR listing_level IS NOT NULL OR listing_power IS NOT NULL THEN RETURN board09.failure('invalid'); END IF;
  ELSIF resource_kind IS NOT NULL OR resource_amount IS NOT NULL THEN RETURN board09.failure('invalid'); END IF;
  SELECT c.enabled INTO category_enabled FROM board09.categories AS c WHERE c.game=game_code AND c.category=category_code FOR SHARE;
  IF NOT coalesce(category_enabled,false) THEN RETURN board09.failure('category_disabled'); END IF;

  IF p_action='create' THEN
    INSERT INTO board09.listings (author_id) VALUES (p_actor) RETURNING * INTO l;
  END IF;
  SELECT coalesce(array_agg(l.id::text||'/'||new_revision::text||'/'||n||'.jpg' ORDER BY n),'{}') INTO uploads
  FROM generate_series(0,images-1) AS numbers(n);
  paths := CASE WHEN keep THEN coalesce(base.image_paths,'{}') ELSE uploads END;
  INSERT INTO board09.revisions (
    id,listing_id,request_id,intent,request_input,game,category,world,title,description,source_lang,
    city_level,power,price,currency,resource_type,resource_amount,contact_username,image_paths,upload_paths
  ) VALUES (
    new_revision,l.id,request,p_action,p_input,game_code,category_code,world_name,listing_title,listing_description,listing_language,
    listing_level,listing_power,listing_price,listing_currency,resource_kind,resource_amount,username,paths,uploads
  );
  INSERT INTO board09.requests VALUES (p_actor,request,l.id,new_revision);
  RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',new_revision,'paths',uploads,'status','uploading');
END;
$$;

CREATE OR REPLACE FUNCTION board09.feed(p_actor bigint, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  page_size integer := coalesce((p_input->>'limit')::integer,20);
  cursor_at timestamptz := (p_input#>>'{cursor,published_at}')::timestamptz;
  cursor_id uuid := (p_input#>>'{cursor,id}')::uuid;
  game_code text := nullif(p_input->>'game','');
  category_code text := nullif(p_input->>'category','');
  trade_side text := nullif(p_input->>'trade_side','');
  trade_subject text := nullif(p_input->>'trade_subject','');
  resource_kind text := nullif(p_input->>'resource_type','');
  world_name text := nullif(lower(btrim(p_input->>'world')),'');
  search_term text := nullif(lower(btrim(coalesce(p_input->>'q',p_input->>'query'))),'');
  currency_code text := nullif(p_input->>'currency','');
  min_level integer := nullif(p_input->>'level_min','')::integer;
  max_level integer := nullif(p_input->>'level_max','')::integer;
  min_power bigint := nullif(p_input->>'power_min','')::bigint;
  max_power bigint := nullif(p_input->>'power_max','')::bigint;
  min_price numeric := nullif(p_input->>'price_min','')::numeric;
  max_price numeric := nullif(p_input->>'price_max','')::numeric;
BEGIN
  IF page_size NOT BETWEEN 1 AND 20 OR (cursor_at IS NULL) <> (cursor_id IS NULL)
    OR (p_input->'cursor' IS NOT NULL AND p_input->'cursor'<>'null'::jsonb AND (cursor_id IS NULL OR cursor_at IS NULL))
    OR (game_code IS NOT NULL AND game_code NOT IN ('global','v1','v3'))
    OR (category_code IS NOT NULL AND category_code NOT IN ('account_sale','account_buy','rss_sale','rss_buy'))
    OR (trade_side IS NOT NULL AND trade_side NOT IN ('buy','sell'))
    OR (trade_subject IS NOT NULL AND trade_subject NOT IN ('account','rss'))
    OR (resource_kind IS NOT NULL AND resource_kind NOT IN ('food','oil','steel','minerals','mixed'))
    OR (trade_subject='rss' AND (min_level IS NOT NULL OR max_level IS NOT NULL OR min_power IS NOT NULL OR max_power IS NOT NULL))
    OR (currency_code IS NOT NULL AND currency_code NOT IN ('USD','EUR','RUB','CNY','VND'))
    OR ((min_price IS NOT NULL OR max_price IS NOT NULL) AND currency_code IS NULL)
    OR length(world_name)>32 OR length(search_term)>120
    OR min_level NOT BETWEEN 1 AND 99 OR max_level NOT BETWEEN 1 AND 99 OR min_level>max_level
    OR min_power NOT BETWEEN 0 AND 999999999999 OR max_power NOT BETWEEN 0 AND 999999999999 OR min_power>max_power
    OR min_price NOT BETWEEN 0 AND 9999999999.99 OR max_price NOT BETWEEN 0 AND 9999999999.99 OR min_price>max_price
  THEN RETURN board09.failure('invalid'); END IF;

  RETURN (
    WITH candidates AS (
      SELECT l.published_at,l.id,board09.card(p_actor,l,r) AS card
      FROM board09.listings AS l JOIN board09.revisions AS r ON r.id=l.published_revision_id
      WHERE l.state='published' AND l.expires_at>now()
        AND (cursor_at IS NULL OR (l.published_at,l.id)<(cursor_at,cursor_id))
        AND board09.can_see(p_actor,l,r)
        AND (game_code IS NULL OR r.game=game_code)
        AND r.category IN ('account_sale','account_buy','rss_sale','rss_buy')
        AND (category_code IS NULL OR r.category=category_code)
        AND (trade_side IS NULL OR (trade_side='buy' AND r.category IN ('account_buy','rss_buy')) OR (trade_side='sell' AND r.category IN ('account_sale','rss_sale')))
        AND (trade_subject IS NULL OR (trade_subject='account' AND r.category IN ('account_buy','account_sale')) OR (trade_subject='rss' AND r.category IN ('rss_buy','rss_sale')))
        AND (resource_kind IS NULL OR r.resource_type=resource_kind)
        AND (world_name IS NULL OR lower(r.world)=world_name)
        AND (search_term IS NULL OR strpos(lower(r.title||' '||r.description),search_term)>0)
        AND (currency_code IS NULL OR r.currency=currency_code)
        AND (min_level IS NULL OR r.city_level>=min_level) AND (max_level IS NULL OR r.city_level<=max_level)
        AND (min_power IS NULL OR r.power>=min_power) AND (max_power IS NULL OR r.power<=max_power)
        AND (min_price IS NULL OR r.price>=min_price) AND (max_price IS NULL OR r.price<=max_price)
      ORDER BY l.published_at DESC,l.id DESC LIMIT page_size+1
    ), page AS (
      SELECT * FROM candidates ORDER BY published_at DESC,id DESC LIMIT page_size
    )
    SELECT jsonb_build_object('ok',true,
      'listings',coalesce((SELECT jsonb_agg(card ORDER BY published_at DESC,id DESC) FROM page),'[]'),
      'next',CASE WHEN (SELECT count(*) FROM candidates)>page_size
        THEN (SELECT jsonb_build_object('published_at',published_at,'id',id) FROM page ORDER BY published_at,id LIMIT 1)
      END)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.aoz_board_v09(p_actor bigint,p_username text,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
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
$$;
UPDATE board09.categories SET enabled=true WHERE game IN ('v1','v3') AND category IN ('account_sale','account_buy','rss_sale','rss_buy');
COMMIT;
