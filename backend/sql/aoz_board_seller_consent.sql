BEGIN;
-- Additive extension; existing listings and their moderation rules remain unchanged.
ALTER TABLE board09.revisions DROP CONSTRAINT revisions_state_check;
ALTER TABLE board09.revisions ADD CONSTRAINT revisions_state_check CHECK (state IN ('uploading','awaiting_seller','pending','approved','rejected','superseded','cancelled'));
CREATE TABLE board09.seller_invites (
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_id uuid NOT NULL UNIQUE REFERENCES board09.listings(id),
 revision_id uuid NOT NULL,
 submitter_id bigint NOT NULL CHECK(submitter_id>0),
 seller_id bigint CHECK(seller_id>0 AND seller_id<>submitter_id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours'),
 accepted_at timestamptz,
 FOREIGN KEY(listing_id,revision_id) REFERENCES board09.revisions(listing_id,id),
 CHECK ((seller_id IS NULL)=(accepted_at IS NULL))
);
CREATE INDEX seller_invites_expiry ON board09.seller_invites(expires_at) WHERE accepted_at IS NULL;
CREATE INDEX seller_invites_submitter ON board09.seller_invites(submitter_id,created_at);
CREATE INDEX seller_invites_seller ON board09.seller_invites(seller_id,accepted_at);
ALTER TABLE board09.seller_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.seller_invites FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON board09.seller_invites TO service_role;

CREATE FUNCTION board09.guard_seller_revision() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF EXISTS(SELECT 1 FROM board09.seller_invites i WHERE i.listing_id=NEW.listing_id AND i.accepted_at IS NULL)
   THEN RAISE EXCEPTION 'seller confirmation required'; END IF;
   -- Contact details belong in the verified contact button, not free text.
   IF (NEW.title||' '||NEW.description||' '||NEW.world) ~* '(^|[^a-z0-9_])@[a-z0-9_]{5,32}([^a-z0-9_]|$)|\+[0-9][0-9 ()-]{8,}[0-9]'
   THEN RAISE EXCEPTION 'unverified contact in listing'; END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM board09.seller_invites i WHERE i.revision_id=NEW.id AND i.accepted_at IS NULL)
      AND (NEW.state IN ('pending','approved') OR NEW.contact_username IS NOT NULL)
   THEN RAISE EXCEPTION 'seller confirmation required'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION board09.guard_seller_revision() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09.guard_seller_revision() TO service_role;
CREATE TRIGGER seller_revision_guard BEFORE INSERT OR UPDATE ON board09.revisions FOR EACH ROW EXECUTE FUNCTION board09.guard_seller_revision();

CREATE FUNCTION public.aoz_board_v09_delegate(p_actor bigint,p_username text,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 access_result jsonb; result jsonb; input jsonb; entry jsonb;
 i board09.seller_invites%ROWTYPE; l board09.listings%ROWTYPE; r board09.revisions%ROWTYPE;
 lookup_id uuid; lookup_token uuid; enabled boolean;
BEGIN
 IF p_actor IS NULL OR p_actor<=0 OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN RETURN board09.failure('invalid'); END IF;
 access_result:=public.aoz_board_v09(p_actor,p_username,'access',jsonb_build_object('lang',p_input->>'lang'));
 IF access_result->'allowed' IS DISTINCT FROM 'true'::jsonb OR access_result->'rules_accepted' IS DISTINCT FROM 'true'::jsonb
 THEN RETURN board09.failure('forbidden'); END IF;

 IF p_action='contact_target' THEN
  result:=public.aoz_board_v09(p_actor,p_username,'contact',p_input);
  IF result->'ok' IS DISTINCT FROM 'true'::jsonb THEN RETURN result; END IF;
  SELECT * INTO l FROM board09.listings WHERE id=(p_input->>'id')::uuid;
  RETURN jsonb_build_object('ok',true,'seller_id',l.author_id::text,'username',result->>'username');
 END IF;

 IF p_action='delegate_create' THEN
  IF p_input->'terms_accepted' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_input->'listing') IS DISTINCT FROM 'object' OR p_input->>'id' IS NOT NULL THEN RETURN board09.failure('invalid'); END IF;
  PERFORM pg_advisory_xact_lock(90409,hashint8(p_actor));
  IF (SELECT count(*) FROM board09.seller_invites inv JOIN board09.listings z ON z.id=inv.listing_id WHERE inv.submitter_id=p_actor AND inv.expires_at>now() AND inv.accepted_at IS NULL AND z.state='unpublished')>=5
    AND NOT EXISTS(SELECT 1 FROM board09.requests WHERE author_id=p_actor AND request_id=(p_input->>'request_id')::uuid)
  THEN RETURN board09.failure('quota'); END IF;
  entry:=(p_input->'listing')||'{"contact":false}'::jsonb;
  IF (coalesce(entry->>'title','')||' '||coalesce(entry->>'description','')||' '||coalesce(entry->>'world','')) ~* '(^|[^a-z0-9_])@[a-z0-9_]{5,32}([^a-z0-9_]|$)|\+[0-9][0-9 ()-]{8,}[0-9]' THEN RETURN board09.failure('invalid'); END IF;
  input:=jsonb_set(p_input,'{listing}',entry)||'{"delegate":true}'::jsonb;
  result:=public.aoz_board_v09(p_actor,p_username,'create',input);
  IF result->'ok' IS DISTINCT FROM 'true'::jsonb THEN RETURN result; END IF;
  INSERT INTO board09.seller_invites(listing_id,revision_id,submitter_id)
  VALUES((result->>'id')::uuid,(result->>'revision_id')::uuid,p_actor) ON CONFLICT(listing_id) DO NOTHING;
  SELECT * INTO i FROM board09.seller_invites WHERE listing_id=(result->>'id')::uuid AND submitter_id=p_actor;
  IF NOT FOUND OR i.expires_at<=now() THEN RETURN board09.failure('state'); END IF;
  IF i.accepted_at IS NULL AND result->>'status'='awaiting_seller' THEN RETURN result||jsonb_build_object('token',i.token); END IF;
  RETURN result;
 END IF;

 IF p_action IN ('delegate_finalize','delegate_link') THEN
  lookup_id:=(p_input->>'id')::uuid;
  SELECT * INTO i FROM board09.seller_invites WHERE listing_id=lookup_id AND submitter_id=p_actor;
 ELSE
  IF p_action NOT IN ('delegate_preview','delegate_accept') THEN RETURN board09.failure('invalid'); END IF;
  lookup_token:=(p_input->>'token')::uuid;
  SELECT * INTO i FROM board09.seller_invites WHERE token=lookup_token;
 END IF;
 IF NOT FOUND THEN RETURN board09.failure('not_found'); END IF;
 IF p_action='delegate_accept' THEN PERFORM pg_advisory_xact_lock(90409,hashint8(p_actor)); END IF;
 SELECT * INTO l FROM board09.listings WHERE id=i.listing_id FOR UPDATE;
 SELECT * INTO r FROM board09.revisions WHERE id=i.revision_id FOR UPDATE;
 SELECT inv.* INTO i FROM board09.seller_invites inv WHERE inv.token=i.token FOR UPDATE;
 IF i.accepted_at IS NOT NULL OR i.expires_at<=now() OR l.state<>'unpublished' OR l.author_id<>i.submitter_id OR r.state NOT IN ('uploading','awaiting_seller') THEN RETURN board09.failure('not_found'); END IF;
 IF p_action IN ('delegate_finalize','delegate_link') THEN
   IF i.submitter_id<>p_actor THEN RETURN board09.failure('not_found'); END IF;
   IF p_action='delegate_finalize' THEN
     IF (p_input->>'revision_id')::uuid IS DISTINCT FROM r.id THEN RETURN board09.failure('not_found'); END IF;
     IF r.state='uploading' THEN
       UPDATE board09.revisions SET state='awaiting_seller',updated_at=now() WHERE id=r.id;
       UPDATE board09.listings SET updated_at=now() WHERE id=l.id;
     END IF;
   ELSIF r.state<>'awaiting_seller' THEN RETURN board09.failure('state'); END IF;
   RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status','awaiting_seller','token',i.token,'expires_at',i.expires_at);
 END IF;
 IF r.state<>'awaiting_seller' OR p_actor=i.submitter_id THEN RETURN board09.failure('not_found'); END IF;
 IF NOT board09.allowed(i.submitter_id,public.aoz_board_v09_role(i.submitter_id)) THEN RETURN board09.failure('forbidden'); END IF;
 SELECT c.enabled INTO enabled FROM board09.categories c WHERE c.game=r.game AND c.category=r.category FOR SHARE;
 IF NOT coalesce(enabled,false) THEN RETURN board09.failure('category_disabled'); END IF;
 IF p_action='delegate_preview' THEN
   RETURN jsonb_build_object('ok',true,'listing',board09.card(p_actor,l,r),'paths',r.image_paths,'expires_at',i.expires_at);
 END IF;
 IF p_input->'accepted' IS DISTINCT FROM 'true'::jsonb OR p_username IS NULL OR p_username !~ '^[A-Za-z0-9_]{5,32}$' THEN RETURN board09.failure('contact_unavailable'); END IF;
 IF (SELECT count(*) FROM board09.listings z WHERE z.author_id=p_actor AND ((z.state='published' AND z.expires_at>now()) OR (z.state='unpublished' AND EXISTS(SELECT 1 FROM board09.revisions rr WHERE rr.listing_id=z.id AND rr.state IN ('uploading','awaiting_seller','pending')))))>=20
 OR (SELECT count(*) FROM board09.seller_invites j WHERE j.seller_id=p_actor AND j.accepted_at>now()-interval '1 day')>=10
 THEN RETURN board09.failure('quota'); END IF;
 UPDATE board09.seller_invites SET seller_id=p_actor,accepted_at=now() WHERE token=i.token;
 -- Author transfers the immutable draft to the consenting seller. Subsequent
 -- edits, withdrawal and contact control use the existing author-only rules.
 UPDATE board09.listings SET author_id=p_actor,contact_revoked=false,updated_at=now() WHERE id=l.id;
 UPDATE board09.revisions SET contact_username=p_username,state='pending',updated_at=now() WHERE id=r.id;
 RETURN jsonb_build_object('ok',true,'id',l.id,'revision_id',r.id,'status','pending');
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN board09.failure('invalid');
END $$;
REVOKE ALL ON FUNCTION public.aoz_board_v09_delegate(bigint,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_v09_delegate(bigint,text,text,jsonb) TO service_role;

CREATE FUNCTION board09.expire_seller_invites() RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l board09.listings%ROWTYPE;r board09.revisions%ROWTYPE;
BEGIN
 FOR l IN SELECT z.* FROM board09.listings z JOIN board09.seller_invites i ON i.listing_id=z.id
  WHERE i.accepted_at IS NULL AND i.expires_at<=now() AND z.state='unpublished'
  ORDER BY i.expires_at LIMIT 30 FOR UPDATE OF z SKIP LOCKED
 LOOP
  FOR r IN SELECT rr.* FROM board09.revisions rr WHERE rr.listing_id=l.id FOR UPDATE LOOP
    PERFORM board09.enqueue_paths(r.image_paths||r.upload_paths);
    UPDATE board09.revisions SET state='cancelled',image_paths='{}',updated_at=now() WHERE id=r.id;
  END LOOP;
  UPDATE board09.listings SET state='deleted',removed_at=now(),updated_at=now() WHERE id=l.id;
 END LOOP;
 DELETE FROM board09.seller_invites i WHERE i.accepted_at IS NULL AND i.expires_at<now()-interval '7 days' AND EXISTS(SELECT 1 FROM board09.listings z WHERE z.id=i.listing_id AND z.state='deleted');
END $$;
REVOKE ALL ON FUNCTION board09.expire_seller_invites() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09.expire_seller_invites() TO service_role;
-- Existing scheduled cleanup implementation, with one bounded extra pass.
CREATE OR REPLACE FUNCTION public.aoz_board_v09_cleanup(p_action text, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  PERFORM board09.expire_seller_invites();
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
    WHERE x.state IN ('expired','closed','hidden') AND x.removed_at<=now()-interval '7 days'
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id=x.id AND rp.status='open')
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
      AND candidate.updated_at<=now()-interval '7 days' AND candidate.id IS DISTINCT FROM x.published_revision_id
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id=x.id AND rp.status='open')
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
      AND NOT EXISTS (SELECT 1 FROM board09.reports rp WHERE rp.listing_id::text=split_part(board09.cleanup.path,'/',1) AND rp.status='open')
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
$function$
;

COMMIT;
