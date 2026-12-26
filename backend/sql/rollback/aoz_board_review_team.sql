-- Offline rollback. Stop the two workers, drain leases and revoke new grants first.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(908711,21);
LOCK TABLE board09.telegram_outbox, public.aoz_board_v09_notices IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
 IF EXISTS(SELECT FROM board09.telegram_outbox WHERE state='sending')
 OR EXISTS(SELECT FROM public.aoz_board_v09_notices WHERE kind='moderator_assigned' AND NOT data?'inactive')
 THEN RAISE EXCEPTION 'Drain worker leases and revoke new moderator grants first'; END IF;
END $$;
-- Retain private delivery evidence. No assignment is resent on rollback.
CREATE TABLE IF NOT EXISTS board09.review_team_archive(
 notice_id uuid PRIMARY KEY, notice jsonb NOT NULL, delivery jsonb, saved_at timestamptz DEFAULT now()
);
ALTER TABLE board09.review_team_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON board09.review_team_archive FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO board09.review_team_archive(notice_id,notice,delivery)
 SELECT n.id,to_jsonb(n),to_jsonb(o) FROM public.aoz_board_v09_notices n
 LEFT JOIN board09.telegram_outbox o ON o.notice_id=n.id WHERE n.kind='moderator_assigned';
DELETE FROM board09.telegram_outbox WHERE kind='moderator_assigned';
DELETE FROM public.aoz_board_v09_notices WHERE kind='moderator_assigned';
DROP FUNCTION public.aoz_board_v09(bigint,text,text,jsonb);
DROP FUNCTION public.aoz_board_telegram_dispatch(text,text,jsonb);
DO $$
DECLARE f text:=pg_get_functiondef('board09.aoz_board_v09(bigint,text,text,jsonb)'::regprocedure);
BEGIN
 IF position('board09.audit(actor_id,action,subject,outcome,revision_id,review_reason) VALUES' in f)=0
 THEN RAISE EXCEPTION 'Unexpected review audit implementation'; END IF;
 EXECUTE replace(replace(f,'board09.audit(actor_id,action,subject,outcome,revision_id,review_reason) VALUES',
 'board09.audit(actor_id,action,subject,outcome)'||chr(10)||'        VALUES'),
 'p_input->>''decision''),(p_input->>''revision_id'')::uuid,left(p_input->>''reason'',500));','p_input->>''decision''));');
END $$;
ALTER FUNCTION board09.aoz_board_v09(bigint,text,text,jsonb) SET SCHEMA public;
ALTER FUNCTION board09.aoz_board_telegram_dispatch(text,text,jsonb) SET SCHEMA public;
DROP INDEX board09.board09_team_history;
DROP INDEX board09.board09_team_notices;
-- Keep extended audit columns and monotonic counters for subsequent deployments.
ALTER TABLE board09.telegram_outbox DROP CONSTRAINT board09_assignment_only,
 ALTER COLUMN listing_id SET NOT NULL,DROP CONSTRAINT telegram_outbox_kind_check,
 ADD CONSTRAINT telegram_outbox_kind_check CHECK(kind IN ('approved','rejected','expired','hidden','moderation_pending'));
ALTER TABLE public.aoz_board_v09_notices DROP CONSTRAINT aoz_board_v09_notices_kind_check,
 ADD CONSTRAINT aoz_board_v09_notices_kind_check CHECK(kind IN ('approved','rejected','hidden','expired','report_resolved','translation_quota','moderation_pending'));
COMMIT;
