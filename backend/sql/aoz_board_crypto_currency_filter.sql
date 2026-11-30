CREATE OR REPLACE FUNCTION board09.feed(p_actor bigint, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
    OR (currency_code IS NOT NULL AND currency_code NOT IN ('USD','EUR','RUB','CNY','VND','USDT','USDC'))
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
$function$
;
