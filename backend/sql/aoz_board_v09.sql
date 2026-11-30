BEGIN;
SET LOCAL lock_timeout = '5s';

-- The 0.7 pilot remains intact. This schema has no direct client access.
CREATE SCHEMA board09;
REVOKE ALL ON SCHEMA board09 FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA board09 TO service_role;

CREATE TABLE board09.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  public_enabled boolean NOT NULL DEFAULT false CHECK (enabled OR NOT public_enabled)
);
INSERT INTO board09.settings DEFAULT VALUES;

CREATE TABLE board09.categories (
  game text NOT NULL CHECK (game IN ('global','v1','v3')),
  category text NOT NULL CHECK (category IN ('alliance_recruitment','looking_for_alliance','other','account_sale')),
  enabled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (game, category),
  CHECK (NOT (game = 'global' AND category = 'account_sale' AND enabled))
);
INSERT INTO board09.categories (game, category)
SELECT * FROM unnest(ARRAY['global','v1','v3']) AS games(game)
CROSS JOIN unnest(ARRAY['alliance_recruitment','looking_for_alliance','other','account_sale']) AS categories(category);

CREATE TABLE board09.members (
  telegram_id bigint PRIMARY KEY CHECK (telegram_id > 0),
  role text NOT NULL CHECK (role IN ('tester','moderator','blocked')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE board09.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id bigint NOT NULL CHECK (author_id > 0),
  state text NOT NULL DEFAULT 'unpublished' CHECK (state IN ('unpublished','published','closed','expired','hidden','deleted')),
  published_revision_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  expires_at timestamptz,
  removed_at timestamptz,
  contact_revoked boolean NOT NULL DEFAULT false,
  CHECK ((published_revision_id IS NULL) = (published_at IS NULL)),
  CHECK ((published_at IS NULL) = (expires_at IS NULL)),
  CHECK (expires_at IS NULL OR expires_at >= published_at),
  CHECK (state <> 'published' OR published_revision_id IS NOT NULL)
);
CREATE INDEX board09_feed ON board09.listings (published_at DESC, id DESC) WHERE state = 'published';
CREATE INDEX board09_expiry ON board09.listings (expires_at, id) WHERE state = 'published';
CREATE INDEX board09_author ON board09.listings (author_id, created_at DESC, id DESC);

CREATE TABLE board09.revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES board09.listings(id),
  request_id uuid NOT NULL,
  intent text NOT NULL CHECK (intent IN ('create','edit','renew')),
  request_input jsonb NOT NULL,
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading','pending','approved','rejected','superseded','cancelled')),
  game text NOT NULL,
  category text NOT NULL,
  world text NOT NULL CHECK (length(world) BETWEEN 1 AND 32),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 1500),
  source_lang text NOT NULL CHECK (source_lang IN ('ru','en','es','vi','ar','zh','hr','it')),
  city_level int CHECK (city_level BETWEEN 1 AND 99),
  power bigint CHECK (power BETWEEN 0 AND 999999999999),
  price numeric(12,2) CHECK (price >= 0),
  currency text CHECK (currency IN ('USD','EUR','RUB','CNY','VND')),
  contact_username text CHECK (contact_username ~ '^[A-Za-z0-9_]{5,32}$'),
  image_paths text[] NOT NULL DEFAULT '{}' CHECK (cardinality(image_paths) <= 5),
  upload_paths text[] NOT NULL DEFAULT '{}' CHECK (cardinality(upload_paths) <= 5),
  reason text CHECK (length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, id),
  FOREIGN KEY (game,category) REFERENCES board09.categories(game,category),
  CHECK ((price IS NULL) = (currency IS NULL))
);
ALTER TABLE board09.listings ADD FOREIGN KEY (id,published_revision_id) REFERENCES board09.revisions(listing_id,id);
CREATE UNIQUE INDEX board09_one_upload ON board09.revisions(listing_id) WHERE state = 'uploading';
CREATE UNIQUE INDEX board09_one_pending ON board09.revisions(listing_id) WHERE state = 'pending';
CREATE INDEX board09_revision_history ON board09.revisions(listing_id, created_at DESC, id DESC);
CREATE INDEX board09_pending ON board09.revisions(created_at,id) WHERE state = 'pending';
CREATE INDEX board09_stale_uploads ON board09.revisions(updated_at,id) WHERE state = 'uploading';
CREATE INDEX board09_revision_images ON board09.revisions USING gin(image_paths);

-- The request key also covers listing creation, when no listing ID exists yet.
CREATE TABLE board09.requests (
  author_id bigint NOT NULL,
  request_id uuid NOT NULL,
  listing_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  PRIMARY KEY (author_id,request_id),
  FOREIGN KEY (listing_id,revision_id) REFERENCES board09.revisions(listing_id,id)
);

CREATE TABLE board09.blocks (
  viewer_id bigint NOT NULL CHECK (viewer_id > 0),
  seller_id bigint NOT NULL CHECK (seller_id > 0),
  PRIMARY KEY (viewer_id,seller_id),
  CHECK (viewer_id <> seller_id)
);
CREATE TABLE board09.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  reporter_id bigint NOT NULL CHECK (reporter_id > 0),
  reason text NOT NULL CHECK (reason IN ('spam','scam','prohibited','abuse','other')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (revision_id,reporter_id),
  FOREIGN KEY (listing_id,revision_id) REFERENCES board09.revisions(listing_id,id)
);
CREATE INDEX board09_open_reports ON board09.reports(created_at,id) WHERE status = 'open';

CREATE TABLE public.aoz_board_v09_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id bigint CHECK (recipient_id > 0),
  kind text NOT NULL CHECK (kind IN ('approved','rejected','hidden','expired','report_resolved','translation_quota')),
  listing_id uuid REFERENCES board09.listings(id),
  data jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(data) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX board09_notice_recipient ON public.aoz_board_v09_notices(recipient_id,created_at DESC,id DESC);

CREATE TABLE board09.cleanup (
  path text PRIMARY KEY CHECK (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-4]\.jpg$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  lease_id uuid,
  lease_until timestamptz,
  CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

ALTER TABLE board09.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.cleanup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aoz_board_v09_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA board09 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.aoz_board_v09_notices FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA board09 TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aoz_board_v09_notices TO service_role;

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('aoz-board-v09-private','aoz-board-v09-private',false,256000,ARRAY['image/jpeg']);

CREATE FUNCTION public.aoz_board_v09_role(p_actor bigint)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT CASE WHEN EXISTS (
    SELECT FROM public.aoz_notification_owner AS o
    WHERE o.singleton AND o.admin_enabled AND o.telegram_id::text = p_actor::text
  ) THEN 'owner' ELSE coalesce((
    SELECT m.role FROM board09.members AS m WHERE m.telegram_id = p_actor
  ), 'member') END;
$$;

CREATE FUNCTION board09.allowed(p_actor bigint, p_role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT p_actor > 0 AND p_role <> 'blocked' AND enabled AND (public_enabled OR p_role <> 'member')
  FROM board09.settings;
$$;

CREATE FUNCTION board09.categories_json()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'game',c.game,'category',c.category,'enabled',c.enabled,
    'restricted',c.game = 'global' AND c.category = 'account_sale'
  ) ORDER BY c.game,c.category), '[]') FROM board09.categories AS c;
$$;

CREATE FUNCTION board09.can_see(p_actor bigint, p_listing board09.listings, p_revision board09.revisions)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT p_listing.state = 'published' AND p_listing.expires_at > now() AND p_revision.id = p_listing.published_revision_id
    AND EXISTS (
      SELECT FROM board09.categories AS c WHERE c.game = p_revision.game AND c.category = p_revision.category AND c.enabled
    ) AND NOT EXISTS (
      SELECT FROM board09.members AS m WHERE m.telegram_id = p_listing.author_id AND m.role = 'blocked'
    ) AND NOT EXISTS (
      SELECT FROM board09.blocks AS b WHERE b.viewer_id = p_actor AND b.seller_id = p_listing.author_id
    );
$$;

CREATE FUNCTION board09.card(p_actor bigint, p_listing board09.listings, p_revision board09.revisions)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id',p_listing.id,'revision_id',p_revision.id,'game',p_revision.game,'category',p_revision.category,
    'world',p_revision.world,'title',p_revision.title,'description',p_revision.description,
    'source_lang',p_revision.source_lang,'contact',p_revision.contact_username IS NOT NULL AND
      (p_revision.id IS DISTINCT FROM p_listing.published_revision_id OR NOT p_listing.contact_revoked),
    'city_level',p_revision.city_level,'power',p_revision.power,'price',p_revision.price,'currency',p_revision.currency,
    'image_count',cardinality(p_revision.image_paths),'created_at',p_listing.created_at,
    'published_at',p_listing.published_at,'expires_at',p_listing.expires_at,'own',p_listing.author_id = p_actor,
    'status',CASE WHEN p_revision.id = p_listing.published_revision_id THEN
      CASE WHEN p_listing.state = 'published' AND p_listing.expires_at <= now()
        THEN 'expired' ELSE p_listing.state END
      ELSE p_revision.state END
  );
$$;

CREATE FUNCTION board09.mine_card(p_actor bigint, p_listing board09.listings, p_base board09.revisions, p_draft board09.revisions)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT board09.card(p_actor,p_listing,p_base) || jsonb_build_object('reason',p_base.reason)
    || CASE WHEN p_draft.id IS NOT NULL AND p_draft.id <> p_base.id THEN
      jsonb_build_object('draft',board09.card(p_actor,p_listing,p_draft) || jsonb_build_object('reason',p_draft.reason))
      ELSE '{}'::jsonb END;
$$;

CREATE FUNCTION public.aoz_board_v09_translation_source(p_actor bigint,p_listing uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce((
    SELECT jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,
      'title',r.title,'description',r.description,'source_lang',r.source_lang)
    FROM board09.listings AS l
    JOIN board09.revisions AS r ON r.id = l.published_revision_id
    WHERE l.id = p_listing AND board09.allowed(p_actor,public.aoz_board_v09_role(p_actor)) AND board09.can_see(p_actor,l,r)
  ), '{"ok":false,"error":"not_found"}'::jsonb);
$$;

CREATE FUNCTION board09.failure(p_error text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT jsonb_build_object('ok',false,'error',p_error);
$$;

CREATE FUNCTION board09.stage(p_actor bigint, p_username text, p_action text, p_input jsonb)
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
      'city_level',base.city_level,'power',base.power,'price',base.price,'currency',base.currency,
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
  IF game_code='global' AND category_code='account_sale' THEN RETURN board09.failure('restricted_category'); END IF;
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
    city_level,power,price,currency,contact_username,image_paths,upload_paths
  ) VALUES (
    new_revision,l.id,request,p_action,p_input,game_code,category_code,world_name,listing_title,listing_description,listing_language,
    listing_level,listing_power,listing_price,listing_currency,username,paths,uploads
  );
  INSERT INTO board09.requests VALUES (p_actor,request,l.id,new_revision);
  RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',new_revision,'paths',uploads,'status','uploading');
END;
$$;

CREATE FUNCTION board09.enqueue_paths(p_paths text[])
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO board09.cleanup(path) SELECT DISTINCT path FROM unnest(p_paths) AS paths(path)
  ON CONFLICT (path) DO NOTHING;
$$;

CREATE FUNCTION board09.mutation(p_actor bigint, p_role text, p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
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
$$;

CREATE TABLE board09.audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id bigint NOT NULL CHECK (actor_id > 0),
  action text NOT NULL CHECK (action IN ('moderate','resolve_report','set_user','set_settings','set_category')),
  subject text NOT NULL,
  outcome text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE board09.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON board09.audit TO service_role;
CREATE INDEX board09_audit_recent ON board09.audit(created_at DESC,id DESC);
CREATE INDEX board09_report_author ON board09.reports(reporter_id,created_at DESC);
CREATE INDEX board09_notice_owner ON public.aoz_board_v09_notices(created_at DESC,id DESC) WHERE recipient_id IS NULL;
CREATE INDEX board09_revisions_cleanup ON board09.revisions(updated_at,id)
  WHERE state IN ('rejected','superseded','cancelled');

CREATE FUNCTION board09.feed(p_actor bigint, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  page_size integer := coalesce((p_input->>'limit')::integer,20);
  cursor_at timestamptz := (p_input#>>'{cursor,published_at}')::timestamptz;
  cursor_id uuid := (p_input#>>'{cursor,id}')::uuid;
  game_code text := nullif(p_input->>'game','');
  category_code text := nullif(p_input->>'category','');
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
    OR (category_code IS NOT NULL AND category_code NOT IN ('alliance_recruitment','looking_for_alliance','other','account_sale'))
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
        AND (category_code IS NULL OR r.category=category_code)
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

CREATE FUNCTION board09.mine(p_actor bigint, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  page_size integer := coalesce((p_input->>'limit')::integer,20);
  cursor_at timestamptz := (p_input#>>'{cursor,created_at}')::timestamptz;
  cursor_id uuid := (p_input#>>'{cursor,id}')::uuid;
BEGIN
  IF page_size NOT BETWEEN 1 AND 20 OR (cursor_at IS NULL) <> (cursor_id IS NULL)
    OR (p_input->'cursor' IS NOT NULL AND p_input->'cursor'<>'null'::jsonb AND (cursor_id IS NULL OR cursor_at IS NULL))
  THEN RETURN board09.failure('invalid'); END IF;
  RETURN (
    WITH candidates AS (
      SELECT l.created_at,l.id,board09.mine_card(p_actor,l,base,draft) AS card
      FROM board09.listings AS l
      JOIN LATERAL (
        SELECT r.* FROM board09.revisions AS r WHERE r.listing_id=l.id
        ORDER BY r.created_at DESC,r.id DESC LIMIT 1
      ) AS newest ON true
      JOIN board09.revisions AS base ON base.id=coalesce(l.published_revision_id,newest.id)
      LEFT JOIN LATERAL (
        SELECT r.* FROM board09.revisions AS r WHERE r.listing_id=l.id AND r.state IN ('uploading','pending','rejected')
          AND (r.created_at,r.id)>(base.created_at,base.id)
        ORDER BY r.created_at DESC,r.id DESC LIMIT 1
      ) AS draft ON true
      WHERE l.author_id=p_actor AND l.state<>'deleted'
        AND (cursor_at IS NULL OR (l.created_at,l.id)<(cursor_at,cursor_id))
      ORDER BY l.created_at DESC,l.id DESC LIMIT page_size+1
    ), page AS (
      SELECT * FROM candidates ORDER BY created_at DESC,id DESC LIMIT page_size
    )
    SELECT jsonb_build_object('ok',true,
      'listings',coalesce((SELECT jsonb_agg(card ORDER BY created_at DESC,id DESC) FROM page),'[]'),
      'next',CASE WHEN (SELECT count(*) FROM candidates)>page_size
        THEN (SELECT jsonb_build_object('created_at',created_at,'id',id) FROM page ORDER BY created_at,id LIMIT 1)
      END)
  );
END;
$$;

CREATE FUNCTION board09.read_listing(p_actor bigint, p_role text, p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  l board09.listings%ROWTYPE;
  r board09.revisions%ROWTYPE;
  draft board09.revisions%ROWTYPE;
  listing_id uuid := (p_input->>'id')::uuid;
  wanted_revision uuid := (p_input->>'revision_id')::uuid;
  own boolean;
  review boolean := p_role IN ('owner','moderator') AND wanted_revision IS NOT NULL;
BEGIN
  IF listing_id IS NULL THEN RETURN board09.failure('invalid'); END IF;
  SELECT * INTO l FROM board09.listings WHERE id=listing_id AND state<>'deleted';
  IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
  own := l.author_id=p_actor;

  IF p_action='contact' THEN
    SELECT * INTO r FROM board09.revisions WHERE id=l.published_revision_id;
    IF NOT FOUND OR NOT board09.can_see(p_actor,l,r) OR l.contact_revoked OR r.contact_username IS NULL
      THEN RETURN board09.failure('not_found'); END IF;
    RETURN jsonb_build_object('ok',true,'username',r.contact_username);
  END IF;

  IF wanted_revision IS NOT NULL AND (own OR review) THEN
    SELECT * INTO r FROM board09.revisions WHERE id=wanted_revision AND listing_id=l.id;
  ELSIF l.published_revision_id IS NOT NULL THEN
    SELECT * INTO r FROM board09.revisions WHERE id=l.published_revision_id;
  ELSIF own THEN
    SELECT * INTO r FROM board09.revisions WHERE listing_id=l.id
    ORDER BY created_at DESC,id DESC LIMIT 1;
  END IF;
  IF r.id IS NULL OR (NOT own AND NOT review AND NOT board09.can_see(p_actor,l,r))
    OR (wanted_revision IS NOT NULL AND wanted_revision<>r.id)
  THEN RETURN board09.failure('not_found'); END IF;

  IF p_action='images' THEN
    IF r.state IN ('uploading','cancelled') THEN RETURN board09.failure('not_found'); END IF;
    RETURN jsonb_build_object('ok',true,'paths',r.image_paths,
      'expires_at',CASE WHEN NOT own AND NOT review THEN l.expires_at END);
  END IF;

  IF own THEN
    IF wanted_revision IS NULL THEN
      SELECT * INTO draft FROM board09.revisions AS candidate WHERE candidate.listing_id=l.id
        AND candidate.state IN ('uploading','pending','rejected')
        AND (candidate.created_at,candidate.id)>(r.created_at,r.id)
      ORDER BY candidate.created_at DESC,candidate.id DESC LIMIT 1;
    END IF;
    RETURN jsonb_build_object('ok',true,'listing',board09.mine_card(p_actor,l,r,draft));
  END IF;
  IF review THEN
    RETURN jsonb_build_object('ok',true,'listing',board09.card(p_actor,l,r)||jsonb_build_object('author_id',l.author_id::text));
  END IF;
  RETURN jsonb_build_object('ok',true,'listing',board09.card(p_actor,l,r));
END;
$$;

CREATE FUNCTION board09.admin_data(p_actor bigint, p_role text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object('ok',true,
    'settings',(SELECT jsonb_build_object('enabled',s.enabled,'public_enabled',s.public_enabled) FROM board09.settings AS s),
    'categories',board09.categories_json(),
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
$$;

CREATE FUNCTION public.aoz_board_v09(p_actor bigint,p_username text,p_action text,p_input jsonb)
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
    UPDATE board09.settings SET enabled=cfg.enabled,public_enabled=cfg.public_enabled WHERE singleton;
    result := jsonb_build_object('enabled',cfg.enabled,'public_enabled',cfg.public_enabled);
    INSERT INTO board09.audit(actor_id,action,subject,outcome) VALUES (p_actor,p_action,'access',result::text);
    RETURN jsonb_build_object('ok',true,'settings',result);
  END IF;

  IF p_action='set_category' THEN
    IF actor_role<>'owner' THEN RETURN board09.failure('forbidden'); END IF;
    IF jsonb_typeof(p_input->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN board09.failure('invalid'); END IF;
    changed := (p_input->>'enabled')::boolean;
    IF p_input->>'game'='global' AND p_input->>'category'='account_sale' AND changed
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

CREATE TABLE board09.contact_access (
  actor_id bigint NOT NULL CHECK (actor_id > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE board09.contact_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.contact_access FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON board09.contact_access TO service_role;
CREATE INDEX board09_contact_rate ON board09.contact_access(actor_id,created_at DESC);
CREATE INDEX board09_contact_cleanup ON board09.contact_access(created_at);

CREATE FUNCTION public.aoz_board_v09_cleanup(p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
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
    WHERE x.state IN ('expired','closed','hidden') AND x.removed_at<=now()-interval '30 days'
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
      AND candidate.updated_at<=now()-interval '30 days' AND candidate.id IS DISTINCT FROM x.published_revision_id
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
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA board09 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA board09 TO service_role;
REVOKE ALL ON FUNCTION public.aoz_board_v09_role(bigint),
  public.aoz_board_v09_translation_source(bigint,uuid),
  public.aoz_board_v09(bigint,text,text,jsonb),
  public.aoz_board_v09_cleanup(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09_role(bigint),
  public.aoz_board_v09_translation_source(bigint,uuid),
  public.aoz_board_v09(bigint,text,text,jsonb),
  public.aoz_board_v09_cleanup(text,jsonb) TO service_role;
COMMIT;
