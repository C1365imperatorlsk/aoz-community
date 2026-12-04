BEGIN;
SET LOCAL lock_timeout = '5s';
-- Isolated from the existing city pilot. No migration or rewrite of pilot rows.
CREATE SCHEMA aoz_hub_sync;
REVOKE ALL ON SCHEMA aoz_hub_sync FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA aoz_hub_sync TO service_role;

CREATE TABLE aoz_hub_sync.settings (
  telegram_id bigint NOT NULL CHECK (telegram_id BETWEEN 1 AND 9007199254740991),
  revision uuid NOT NULL,
  updated_at timestamptz NOT NULL,
  last_mutation_id uuid NOT NULL,
  last_base_revision uuid,
  payload jsonb,
  PRIMARY KEY (telegram_id),
  CHECK (payload IS NULL OR (
    jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 262144
  ))
);

ALTER TABLE aoz_hub_sync.settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE aoz_hub_sync.settings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE aoz_hub_sync.settings TO service_role;

CREATE FUNCTION public.aoz_hub_sync_settings(
  p_owner bigint,
  p_action text,
  p_expected_revision uuid,
  p_mutation_id uuid,
  p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  stored aoz_hub_sync.settings%ROWTYPE;
  current_profile jsonb;
  conflict boolean := false;
BEGIN
  IF p_owner IS NULL OR p_owner NOT BETWEEN 1 AND 9007199254740991 OR
     p_action IS NULL OR p_action NOT IN ('read', 'write', 'delete') OR
     (p_action = 'read' AND (p_expected_revision IS NOT NULL OR p_mutation_id IS NOT NULL)) OR
     (p_action <> 'read' AND p_mutation_id IS NULL) OR
     ((p_action = 'write') <> (p_data IS NOT NULL)) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid Hub sync request';
  END IF;

  IF p_action <> 'read' THEN
    -- Serialize writes per account and group, including the case where no row exists yet.
    PERFORM pg_catalog.pg_advisory_xact_lock(1311913461, pg_catalog.hashtext(p_owner::text));
  END IF;

  SELECT * INTO stored FROM aoz_hub_sync.settings
  WHERE telegram_id = p_owner;

  IF p_action <> 'read' THEN
    IF stored.last_mutation_id = p_mutation_id THEN
      -- A retry of the same operation returns the committed result without another write.
      conflict := stored.last_base_revision IS DISTINCT FROM p_expected_revision OR stored.payload IS DISTINCT FROM p_data;
    ELSIF stored.revision IS DISTINCT FROM p_expected_revision THEN
      conflict := true;
    ELSE
      -- Keep a revision-only tombstone after delete so an old first upload cannot recreate the profile.
      INSERT INTO aoz_hub_sync.settings (telegram_id, revision, updated_at, last_mutation_id, last_base_revision, payload)
      VALUES (p_owner, pg_catalog.gen_random_uuid(), pg_catalog.clock_timestamp(), p_mutation_id, p_expected_revision, p_data)
      ON CONFLICT (telegram_id) DO UPDATE SET
        revision = EXCLUDED.revision,
        updated_at = EXCLUDED.updated_at,
        last_mutation_id = EXCLUDED.last_mutation_id,
        last_base_revision = EXCLUDED.last_base_revision,
        payload = EXCLUDED.payload
      RETURNING * INTO stored;
    END IF;
  END IF;

  IF stored.revision IS NOT NULL THEN
    current_profile := jsonb_build_object('data', stored.payload, 'revision', stored.revision, 'updatedAt', stored.updated_at);
  END IF;
  IF conflict THEN
    RETURN jsonb_build_object('ok', false, 'error', 'conflict', 'profile', current_profile);
  END IF;
  RETURN jsonb_build_object('ok', true, 'profile', current_profile);
END;
$$;

REVOKE ALL ON FUNCTION public.aoz_hub_sync_settings(bigint, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.aoz_hub_sync_settings(bigint, text, uuid, uuid, jsonb) TO service_role;

COMMIT;
