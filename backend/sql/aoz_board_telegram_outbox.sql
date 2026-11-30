BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE board09.telegram_dispatch_config (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 secret text NOT NULL CHECK(length(secret)>=64)
);
INSERT INTO board09.telegram_dispatch_config(secret) VALUES(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
CREATE TABLE board09.telegram_outbox (
 notice_id uuid PRIMARY KEY REFERENCES public.aoz_board_v09_notices(id),
 recipient_id bigint NOT NULL CHECK(recipient_id>0),
 kind text NOT NULL CHECK(kind IN ('approved','rejected','expired','hidden')),
 listing_id uuid NOT NULL,
 lang text NOT NULL CHECK(lang IN ('ru','en','es','vi','ar','zh','hr','it')),
 title text NOT NULL,
 reason text,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','sent','failed','uncertain')),
 attempts int NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid,
 lease_until timestamptz,
 telegram_message_id bigint,
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX board09_telegram_due ON board09.telegram_outbox(next_at,notice_id) WHERE state='queued';
ALTER TABLE board09.telegram_dispatch_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE board09.telegram_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.telegram_dispatch_config,board09.telegram_outbox FROM PUBLIC,anon,authenticated;
GRANT SELECT ON board09.telegram_dispatch_config TO service_role;
GRANT SELECT,INSERT,UPDATE ON board09.telegram_outbox TO service_role;
CREATE FUNCTION board09.enqueue_telegram_notice() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r board09.revisions%ROWTYPE;
BEGIN
 IF NEW.recipient_id IS NULL OR NEW.listing_id IS NULL OR NEW.kind NOT IN ('approved','rejected','expired','hidden') THEN RETURN NEW; END IF;
 SELECT v.* INTO r FROM board09.revisions v JOIN board09.listings l ON l.id=v.listing_id
 WHERE l.id=NEW.listing_id AND v.id=coalesce((NEW.data->>'revision_id')::uuid,l.published_revision_id);
 INSERT INTO board09.telegram_outbox(notice_id,recipient_id,kind,listing_id,lang,title,reason)
 VALUES(NEW.id,NEW.recipient_id,NEW.kind,NEW.listing_id,coalesce(r.source_lang,'en'),coalesce(r.title,''),left(NEW.data->>'reason',500))
 ON CONFLICT(notice_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION board09.enqueue_telegram_notice() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION board09.enqueue_telegram_notice() TO service_role;
CREATE TRIGGER board09_telegram_notice AFTER INSERT ON public.aoz_board_v09_notices FOR EACH ROW EXECUTE FUNCTION board09.enqueue_telegram_notice();
CREATE FUNCTION public.aoz_board_telegram_dispatch(p_key text,p_action text,p_input jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item board09.telegram_outbox%ROWTYPE; lease uuid; outcome text; delay_seconds int; msg_id bigint;
BEGIN
 IF p_key IS NULL OR NOT EXISTS(SELECT 1 FROM board09.telegram_dispatch_config WHERE singleton AND secret=p_key AND enabled) THEN RETURN jsonb_build_object('ok',false,'error','forbidden'); END IF;
 IF p_action='claim' THEN
  UPDATE board09.telegram_outbox SET state='uncertain',last_error='lease_expired',lease_id=NULL,lease_until=NULL,updated_at=now() WHERE state='sending' AND lease_until<=now();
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
END $$;
REVOKE ALL ON FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb) TO service_role;
-- Only expire listings; do not claim unrelated media cleanup leases.
CREATE FUNCTION board09.expire_for_telegram() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l board09.listings%ROWTYPE; n int:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM board09.telegram_dispatch_config WHERE singleton AND enabled) THEN RETURN 0; END IF;
 FOR l IN SELECT * FROM board09.listings WHERE state='published' AND expires_at<=now() ORDER BY expires_at,id LIMIT 50 FOR UPDATE SKIP LOCKED LOOP
  UPDATE board09.listings SET state='expired',removed_at=expires_at,updated_at=now() WHERE id=l.id;
  INSERT INTO public.aoz_board_v09_notices(recipient_id,kind,listing_id) VALUES(l.author_id,'expired',l.id);
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION board09.expire_for_telegram() FROM PUBLIC,anon,authenticated;
COMMIT;