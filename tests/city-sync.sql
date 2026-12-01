-- Run on a test database after applying backend/sql/aoz_city_sync.sql.
BEGIN;

DO $$
DECLARE
  checked_role text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'aoz_city_sync.profiles'::regclass) THEN
    RAISE EXCEPTION 'City profiles must have row-level security';
  END IF;
  FOR checked_role IN SELECT unnest(ARRAY['anon', 'authenticated']) LOOP
    IF has_schema_privilege(checked_role, 'aoz_city_sync', 'USAGE') OR
       has_table_privilege(checked_role, 'aoz_city_sync.profiles', 'SELECT, INSERT, UPDATE, DELETE') OR
       has_function_privilege(checked_role, 'public.aoz_city_sync_profile(bigint,text,text,uuid,uuid,jsonb)', 'EXECUTE') THEN
      RAISE EXCEPTION 'Client role % has direct city sync privileges', checked_role;
    END IF;
  END LOOP;
  IF has_table_privilege('service_role', 'aoz_city_sync.profiles', 'DELETE, TRUNCATE') THEN
    RAISE EXCEPTION 'RPC role has unnecessary destructive privileges';
  END IF;
END;
$$;

SET LOCAL ROLE service_role;

DO $$
DECLARE
  profile_one jsonb := '{"levels":{"main":20},"target":25,"stock":["","0","23","","",""]}';
  profile_two jsonb := '{"levels":{"main":21},"target":25,"stock":["","10","23","","",""]}';
  first_mutation uuid := 'e5ad3672-509c-46e4-9d85-540383301b11';
  second_mutation uuid := '2ad65e21-c632-4006-8ebe-b705413ea727';
  third_mutation uuid := '2ad65e21-c632-4006-8ebe-b705413ea728';
  delete_mutation uuid := '86b3e878-659a-428b-9c27-9df12b1a09f2';
  other_mutation uuid := '86b3e878-659a-428b-9c27-9df12b1a09f3';
  first_result jsonb;
  second_result jsonb;
  deleted_result jsonb;
  result jsonb;
  first_revision uuid;
  second_revision uuid;
  deleted_revision uuid;
BEGIN
  result := public.aoz_city_sync_profile(9001, 'global', 'read', NULL, NULL, NULL);
  IF result IS DISTINCT FROM '{"ok":true,"profile":null}'::jsonb THEN
    RAISE EXCEPTION 'An owner with no profile must see an empty state';
  END IF;

  first_result := public.aoz_city_sync_profile(9001, 'global', 'write', NULL, first_mutation, profile_one);
  first_revision := (first_result #>> '{profile,revision}')::uuid;
  IF first_result->'ok' IS DISTINCT FROM 'true'::jsonb OR first_revision IS NULL OR
     first_result #> '{profile,data}' IS DISTINCT FROM profile_one OR first_result #>> '{profile,updatedAt}' IS NULL THEN
    RAISE EXCEPTION 'Initial save must return new revision, time and data';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'write', NULL, first_mutation, profile_one);
  IF result IS DISTINCT FROM first_result THEN
    RAISE EXCEPTION 'An identical retry must return the original result';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'write', first_revision, first_mutation, profile_two);
  IF result->>'error' IS DISTINCT FROM 'conflict' OR result->'profile' IS DISTINCT FROM first_result->'profile' THEN
    RAISE EXCEPTION 'Reusing a mutation ID for changed input must never write';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'write', NULL, second_mutation, profile_two);
  IF result->>'error' IS DISTINCT FROM 'conflict' OR result->'profile' IS DISTINCT FROM first_result->'profile' THEN
    RAISE EXCEPTION 'Two devices creating from the same empty baseline must conflict';
  END IF;

  second_result := public.aoz_city_sync_profile(9001, 'global', 'write', first_revision, second_mutation, profile_two);
  second_revision := (second_result #>> '{profile,revision}')::uuid;
  IF second_result->'ok' IS DISTINCT FROM 'true'::jsonb OR second_revision IS NULL OR second_revision = first_revision OR
     second_result #> '{profile,data}' IS DISTINCT FROM profile_two THEN
    RAISE EXCEPTION 'A matching revision permits an update';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'delete', first_revision, delete_mutation, NULL);
  IF result->>'error' IS DISTINCT FROM 'conflict' OR result->'profile' IS DISTINCT FROM second_result->'profile' THEN
    RAISE EXCEPTION 'A stale delete must preserve the current cloud data';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'china', 'read', NULL, NULL, NULL);
  IF result->'profile' IS DISTINCT FROM 'null'::jsonb THEN
    RAISE EXCEPTION 'Global data must be isolated from China';
  END IF;
  PERFORM public.aoz_city_sync_profile(9001, 'china', 'write', NULL, first_mutation, profile_one);
  result := public.aoz_city_sync_profile(9002, 'global', 'read', NULL, NULL, NULL);
  IF result->'profile' IS DISTINCT FROM 'null'::jsonb THEN
    RAISE EXCEPTION 'Owners must be isolated';
  END IF;
  PERFORM public.aoz_city_sync_profile(9002, 'global', 'write', NULL, first_mutation, profile_one);

  deleted_result := public.aoz_city_sync_profile(9001, 'global', 'delete', second_revision, delete_mutation, NULL);
  deleted_revision := (deleted_result #>> '{profile,revision}')::uuid;
  IF deleted_result->'ok' IS DISTINCT FROM 'true'::jsonb OR deleted_revision IS NULL OR deleted_revision = second_revision OR
     deleted_result #> '{profile,data}' IS DISTINCT FROM 'null'::jsonb OR EXISTS (
       SELECT 1 FROM aoz_city_sync.profiles WHERE telegram_id = 9001 AND game_group = 'global' AND payload IS NOT NULL
     ) THEN
    RAISE EXCEPTION 'Delete must clear cloud content and advance the revision';
  END IF;
  result := public.aoz_city_sync_profile(9001, 'global', 'delete', second_revision, delete_mutation, NULL);
  IF result IS DISTINCT FROM deleted_result THEN
    RAISE EXCEPTION 'An identical delete retry must return the previous tombstone';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'write', NULL, first_mutation, profile_one);
  IF result->>'error' IS DISTINCT FROM 'conflict' OR result->'profile' IS DISTINCT FROM deleted_result->'profile' THEN
    RAISE EXCEPTION 'A stale first write cannot recreate a deleted profile';
  END IF;
  result := public.aoz_city_sync_profile(9001, 'global', 'write', second_revision, third_mutation, profile_two);
  IF result->>'error' IS DISTINCT FROM 'conflict' OR result->'profile' IS DISTINCT FROM deleted_result->'profile' THEN
    RAISE EXCEPTION 'A stale update cannot recreate a deleted profile';
  END IF;

  result := public.aoz_city_sync_profile(9001, 'global', 'write', deleted_revision, other_mutation, profile_one);
  IF result->'ok' IS DISTINCT FROM 'true'::jsonb OR result #> '{profile,data}' IS DISTINCT FROM profile_one THEN
    RAISE EXCEPTION 'An explicit save against the current tombstone can resume sync';
  END IF;
  result := public.aoz_city_sync_profile(9001, 'china', 'read', NULL, NULL, NULL);
  IF result #> '{profile,data}' IS DISTINCT FROM profile_one THEN
    RAISE EXCEPTION 'Changing or deleting Global must preserve China';
  END IF;
  result := public.aoz_city_sync_profile(9002, 'global', 'read', NULL, NULL, NULL);
  IF result #> '{profile,data}' IS DISTINCT FROM profile_one THEN
    RAISE EXCEPTION 'Changes for one owner must preserve the other owner';
  END IF;

  BEGIN
    PERFORM public.aoz_city_sync_profile(9001, 'v3', 'read', NULL, NULL, NULL);
    RAISE EXCEPTION 'The database accepted a third profile group';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.aoz_city_sync_profile(9003, 'global', 'write', NULL, first_mutation, '{"screenshot":"text"}');
    RAISE EXCEPTION 'The database accepted an arbitrary payload';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;

ROLLBACK;
