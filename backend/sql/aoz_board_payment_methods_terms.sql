BEGIN;
ALTER TABLE board09.revisions ADD COLUMN payment_methods text[] NOT NULL DEFAULT '{}';
ALTER TABLE board09.revisions ADD CONSTRAINT board09_payment_methods_valid CHECK (array_position(payment_methods,NULL) IS NULL AND cardinality(payment_methods)<=12 AND payment_methods <@ ARRAY['usdt_trc20','usdt_ton','usdt_bep20','usdc','paypal','wise','revolut','alipay','wechat','sbp','bank','agreement']::text[]);
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_currency_check;
ALTER TABLE board09.revisions ADD CONSTRAINT revisions_currency_check CHECK (currency IN ('USD','EUR','RUB','CNY','VND','USDT','USDC'));
CREATE OR REPLACE FUNCTION board09.stage(p_actor bigint, p_username text, p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  payment_codes text[] := '{}';
  username text;
  category_enabled boolean;
BEGIN
  IF request IS NULL OR images NOT BETWEEN 0 AND 5 OR (keep AND images <> 0)
    OR (p_action = 'create' AND (listing_id IS NOT NULL OR keep))
    OR (p_action <> 'create' AND listing_id IS NULL)
  THEN RETURN board09.failure('invalid'); END IF;
  IF p_input->'terms_accepted' IS DISTINCT FROM 'true'::jsonb THEN RETURN board09.failure('terms_required'); END IF;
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
      'city_level',base.city_level,'power',base.power,'resource_type',base.resource_type,'resource_amount',base.resource_amount,'price',base.price,'currency',base.currency,'payment_methods',base.payment_methods,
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
  IF entry ? 'payment_methods' THEN
    IF jsonb_typeof(entry->'payment_methods') IS DISTINCT FROM 'array' THEN RETURN board09.failure('invalid'); END IF;
    IF jsonb_array_length(entry->'payment_methods')>12 OR EXISTS (SELECT 1 FROM jsonb_array_elements(entry->'payment_methods') AS elem(v) WHERE jsonb_typeof(elem.v)<>'string' OR NOT ((elem.v #>> '{}') = ANY (ARRAY['usdt_trc20','usdt_ton','usdt_bep20','usdc','paypal','wise','revolut','alipay','wechat','sbp','bank','agreement']::text[]))) THEN RETURN board09.failure('invalid'); END IF;
    SELECT coalesce(array_agg(DISTINCT v ORDER BY v),'{}') INTO payment_codes FROM jsonb_array_elements_text(entry->'payment_methods') AS e(v);
  END IF;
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
    OR (listing_currency IS NOT NULL AND listing_currency NOT IN ('USD','EUR','RUB','CNY','VND','USDT','USDC'))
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
    city_level,power,price,currency,resource_type,resource_amount,contact_username,image_paths,upload_paths,payment_methods
  ) VALUES (
    new_revision,l.id,request,p_action,p_input,game_code,category_code,world_name,listing_title,listing_description,listing_language,
    listing_level,listing_power,listing_price,listing_currency,resource_kind,resource_amount,username,paths,uploads,payment_codes
  );
  INSERT INTO board09.requests VALUES (p_actor,request,l.id,new_revision);
  RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',new_revision,'paths',uploads,'status','uploading');
END;
$function$
;
CREATE OR REPLACE FUNCTION board09.card(p_actor bigint, p_listing board09.listings, p_revision board09.revisions)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id',p_listing.id,'revision_id',p_revision.id,'game',p_revision.game,'category',p_revision.category,
    'world',p_revision.world,'title',p_revision.title,'description',p_revision.description,
    'source_lang',p_revision.source_lang,'contact',p_revision.contact_username IS NOT NULL AND
      (p_revision.id IS DISTINCT FROM p_listing.published_revision_id OR NOT p_listing.contact_revoked),
    'city_level',p_revision.city_level,'power',p_revision.power,'resource_type',p_revision.resource_type,'resource_amount',p_revision.resource_amount,'price',p_revision.price,'currency',p_revision.currency,'payment_methods',p_revision.payment_methods,
    'image_count',cardinality(p_revision.image_paths),'created_at',p_listing.created_at,
    'published_at',p_listing.published_at,'expires_at',p_listing.expires_at,'own',p_listing.author_id = p_actor,
    'status',CASE WHEN p_revision.id = p_listing.published_revision_id THEN
      CASE WHEN p_listing.state = 'published' AND p_listing.expires_at <= now()
        THEN 'expired' ELSE p_listing.state END
      ELSE p_revision.state END
  );
$function$
;
COMMIT;