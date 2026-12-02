-- Least-privilege hardening for Wrynch's public schema.
-- Preserve authenticated SELECT access and the existing RPC write architecture.
-- This migration does not modify customer data, memberships, or application rows.

-- Remove table-level capabilities that ordinary API users do not require.
REVOKE REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- PostgreSQL also supports column-level REFERENCES grants; remove those explicitly.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT table_schema, table_name, column_name
      FROM information_schema.column_privileges
     WHERE table_schema = 'public'
       AND grantee IN ('anon', 'authenticated')
       AND privilege_type = 'REFERENCES'
  LOOP
    EXECUTE format(
      'REVOKE REFERENCES (%I) ON TABLE %I.%I FROM %I',
      r.column_name, r.table_schema, r.table_name,
      CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.enabled_roles WHERE role_name = 'anon'
      ) THEN 'anon' ELSE 'authenticated' END
    );
  END LOOP;
END
$$;

-- Prevent future tables and sequences created by the migration owner from
-- inheriting broad API-role grants. Existing SELECT grants remain untouched.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- Deliberately do not alter supabase_admin-owned defaults here. The connected
-- migration role is not authorized to change that role's defaults; that item
-- requires Supabase-admin action/support rather than privilege escalation.
