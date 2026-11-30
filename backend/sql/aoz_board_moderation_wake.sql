BEGIN;
CREATE OR REPLACE FUNCTION board09.wake_moderation_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM new_notices WHERE kind='moderation_pending' AND state='queued' AND next_at<=now()) THEN RETURN NULL; END IF;
 IF TG_NARGS<>1 OR TG_ARGV[0] !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/aoz-board-telegram$' THEN RETURN NULL; END IF;
 SELECT secret INTO k FROM board09.telegram_dispatch_config WHERE singleton AND enabled;
 IF k IS NOT NULL THEN
  PERFORM net.http_post(url:=TG_ARGV[0],headers:=jsonb_build_object('Content-Type','application/json','x-aoz-dispatch-key',k),body:='{}'::jsonb,timeout_milliseconds:=55000);
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN
 -- The existing minute scheduler is the fallback. Never interrupt submission or log secrets.
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION board09.wake_moderation_notice() FROM PUBLIC, anon, authenticated;
COMMIT;
-- Deployment-specific: after configuring this environment's own scheduler,
-- install the trigger with this environment's worker URL (never a production URL in tests).
-- CREATE TRIGGER board09_wake_moderation_notice AFTER INSERT ON board09.telegram_outbox
-- REFERENCING NEW TABLE AS new_notices FOR EACH STATEMENT EXECUTE FUNCTION
-- board09.wake_moderation_notice('https://<CURRENT_PROJECT_REF>.supabase.co/functions/v1/aoz-board-telegram');
