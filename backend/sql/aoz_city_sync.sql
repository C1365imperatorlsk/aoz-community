BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA aoz_city_sync;
REVOKE ALL ON SCHEMA aoz_city_sync FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA aoz_city_sync TO service_role;

CREATE TABLE aoz_city_sync.profiles (
  telegram_id bigint NOT NULL CHECK (telegram_id BETWEEN 1 AND 9007199254740991),
  game_group text NOT NULL CHECK (game_group IN ('global', 'china')),
  revision uuid NOT NULL,
  updated_at timestamptz NOT NULL,
  last_mutation_id uuid NOT NULL,
  last_base_revision uuid,
  payload jsonb,
  PRIMARY KEY (telegram_id, game_group),
  CHECK (payload IS NULL OR (
    jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 32768 AND
    payload ?& ARRAY['levels', 'stock', 'target'] AND
    payload - ARRAY['levels', 'stock', 'target', 'systems'] = '{}'::jsonb AND
    jsonb_typeof(payload->'levels') = 'object' AND
    jsonb_typeof(payload->'stock') = 'array' AND
    jsonb_typeof(payload->'target') = 'number' AND
    (NOT (payload ? 'systems') OR (
      jsonb_typeof(payload->'systems') = 'object' AND
      (payload->'systems') ? 'details' AND
      (payload->'systems') - 'details' = '{}'::jsonb AND
      payload #>> '{systems,details,schema}' IS NOT DISTINCT FROM '1'
    ))
  ))
);

ALTER TABLE aoz_city_sync.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE aoz_city_sync.profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE aoz_city_sync.profiles TO service_role;

CREATE FUNCTION public.aoz_city_sync_profile(
  p_owner bigint,
  p_group text,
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
  stored aoz_city_sync.profiles%ROWTYPE;
  current_profile jsonb;
  conflict boolean := false;
BEGIN
  IF p_owner IS NULL OR p_owner NOT BETWEEN 1 AND 9007199254740991 OR
     p_group IS NULL OR p_group NOT IN ('global', 'china') OR
     p_action IS NULL OR p_action NOT IN ('read', 'write', 'delete') OR
     (p_action = 'read' AND (p_expected_revision IS NOT NULL OR p_mutation_id IS NOT NULL)) OR
     (p_action <> 'read' AND p_mutation_id IS NULL) OR
     ((p_action = 'write') <> (p_data IS NOT NULL)) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid city sync request';
  END IF;

  IF p_action <> 'read' THEN
    -- Serialize writes per account and group, including the case where no row exists yet.
    PERFORM pg_catalog.pg_advisory_xact_lock(1311913457, pg_catalog.hashtext(p_owner::text || ':' || p_group));
  END IF;

  SELECT * INTO stored FROM aoz_city_sync.profiles
  WHERE telegram_id = p_owner AND game_group = p_group;

  IF p_action <> 'read' THEN
    IF stored.last_mutation_id = p_mutation_id THEN
      -- A retry of the same operation returns the committed result without another write.
      conflict := stored.last_base_revision IS DISTINCT FROM p_expected_revision OR stored.payload IS DISTINCT FROM p_data;
    ELSIF stored.revision IS DISTINCT FROM p_expected_revision THEN
      conflict := true;
    ELSE
      -- Keep a revision-only tombstone after delete so an old first upload cannot recreate the profile.
      INSERT INTO aoz_city_sync.profiles (telegram_id, game_group, revision, updated_at, last_mutation_id, last_base_revision, payload)
      VALUES (p_owner, p_group, pg_catalog.gen_random_uuid(), pg_catalog.clock_timestamp(), p_mutation_id, p_expected_revision, p_data)
      ON CONFLICT (telegram_id, game_group) DO UPDATE SET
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

REVOKE ALL ON FUNCTION public.aoz_city_sync_profile(bigint, text, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.aoz_city_sync_profile(bigint, text, text, uuid, uuid, jsonb) TO service_role;

COMMIT;
