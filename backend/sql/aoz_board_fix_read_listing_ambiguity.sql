CREATE OR REPLACE FUNCTION board09.read_listing(p_actor bigint, p_role text, p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
    SELECT * INTO r FROM board09.revisions WHERE id=wanted_revision AND board09.revisions.listing_id=l.id;
  ELSIF l.published_revision_id IS NOT NULL THEN
    SELECT * INTO r FROM board09.revisions WHERE id=l.published_revision_id;
  ELSIF own THEN
    SELECT * INTO r FROM board09.revisions WHERE board09.revisions.listing_id=l.id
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
$function$
;
