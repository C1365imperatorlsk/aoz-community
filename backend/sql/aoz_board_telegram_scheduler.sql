BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
REVOKE ALL ON SCHEMA net FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated;
CREATE FUNCTION board09.tick_telegram(p_url text) RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE k text; request_id bigint;
BEGIN
 IF p_url IS NULL OR p_url !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/aoz-board-telegram$' THEN RAISE EXCEPTION 'invalid endpoint'; END IF;
 SELECT secret INTO k FROM board09.telegram_dispatch_config WHERE singleton AND enabled;
 IF k IS NULL THEN RETURN NULL; END IF;
 PERFORM board09.expire_for_telegram();
 UPDATE board09.telegram_outbox SET state='uncertain',last_error='lease_expired',lease_id=NULL,lease_until=NULL,updated_at=now() WHERE state='sending' AND lease_until<=now();
 IF NOT EXISTS(SELECT 1 FROM board09.telegram_outbox WHERE state='queued' AND next_at<=now() AND attempts<5) THEN RETURN NULL; END IF;
 SELECT net.http_post(url:=p_url,headers:=jsonb_build_object('Content-Type','application/json','x-aoz-dispatch-key',k),body:='{}'::jsonb,timeout_milliseconds:=55000) INTO request_id;
 RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION board09.tick_telegram(text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
-- Deployment-specific step: schedule the worker using the CURRENT project's URL.
-- Keep enabled=false on every test or restored database; never schedule a production endpoint there.
