-- Least-privilege regression checks. Run after all migrations via scripts/test-db.sh.
\set ON_ERROR_STOP 1
DO $$
DECLARE
  n bigint;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_privileges
     WHERE table_schema = 'public'
       AND grantee IN ('anon', 'authenticated')
       AND privilege_type IN ('REFERENCES', 'TRIGGER')
  ) THEN
    RAISE EXCEPTION 'API roles retain table REFERENCES or TRIGGER privileges';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.column_privileges
     WHERE table_schema = 'public'
       AND grantee IN ('anon', 'authenticated')
       AND privilege_type = 'REFERENCES'
  ) THEN
    RAISE EXCEPTION 'API roles retain column REFERENCES privileges';
  END IF;

  SELECT count(*) INTO n
    FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
   WHERE d.defaclrole = 'postgres'::regrole
     AND d.defaclnamespace = 'public'::regnamespace
     AND d.defaclobjtype IN ('r', 'S')
     AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole);
  IF n <> 0 THEN
    RAISE EXCEPTION 'postgres default privileges still grant table/sequence access to API roles (% rows)', n;
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.inspection', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated SELECT access to inspection was unintentionally removed';
  END IF;

  IF has_table_privilege('authenticated', 'public.inspection', 'REFERENCES')
     OR has_table_privilege('authenticated', 'public.inspection', 'TRIGGER') THEN
    RAISE EXCEPTION 'authenticated retains unnecessary privileges on inspection';
  END IF;
END
$$;
