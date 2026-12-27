-- HUANYU GLOBAL M0.3 runtime DB role separation TEMPLATE.
-- REVIEW REQUIRED: adapt ownership, schema/table/view names, PostgreSQL version,
-- deployment identity provider and existing grants before use.
-- NEVER run directly against production without staging validation and backup.

-- Prefer NOLOGIN group roles; bind actual LOGIN roles to secret-managed credentials
-- through deployment/DBA provisioning. Do not put passwords in this file.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_public_api_group') THEN
    CREATE ROLE huanyu_public_api_group NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_admin_api_group') THEN
    CREATE ROLE huanyu_admin_api_group NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_worker_public_group') THEN
    CREATE ROLE huanyu_worker_public_group NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_worker_internal_group') THEN
    CREATE ROLE huanyu_worker_internal_group NOLOGIN;
  END IF;
END $$;

-- Public API: no access to internal schema, and no broad table grants.
REVOKE ALL ON SCHEMA internal FROM huanyu_public_read;
REVOKE ALL ON SCHEMA internal FROM huanyu_public_api_group;
GRANT USAGE ON SCHEMA public TO huanyu_public_api_group;

-- Grant only curated published views after those views are created and reviewed.
-- Example names are placeholders; replace with the actual view names.
-- GRANT SELECT ON public.public_product_listing_v TO huanyu_public_api_group;
-- GRANT SELECT ON public.public_product_detail_v TO huanyu_public_api_group;
-- GRANT SELECT ON public.public_category_tree_v TO huanyu_public_api_group;
-- GRANT SELECT ON public.public_content_v TO huanyu_public_api_group;

-- Admin runtime identity: server-side only. Grant the minimum required table/view
-- privileges by module. Avoid blanket ALL TABLES grants in production.
GRANT USAGE ON SCHEMA public, internal TO huanyu_admin_api_group;
-- Example grants must be narrowed to the actual tables and operations needed.
-- GRANT SELECT, INSERT, UPDATE ON internal."Supplier" TO huanyu_admin_api_group;
-- GRANT SELECT, INSERT ON internal."SupplierCost" TO huanyu_admin_api_group;
-- Do not grant DELETE on historical cost, quote snapshot or audit tables.

-- Worker identities must be granted per queue and task. AI workers should not receive
-- SELECT on SupplierCost / QuoteCostSnapshot unless a separately approved use case exists.
GRANT USAGE ON SCHEMA public TO huanyu_worker_public_group;
-- GRANT SELECT ON public.public_product_detail_v TO huanyu_worker_public_group;

-- Existing huanyu_app has broad public/internal privileges in the M0.1 draft.
-- Do not revoke it until the new admin identity is deployed and smoke-tested.
-- Migration plan: create new identities -> deploy separate connection pools -> verify
-- traffic -> revoke old grants -> remove old credential from runtime secret store.

-- Audit and sensitive historical tables should be append-only for runtime roles.
-- Example after ownership and table names are verified:
-- REVOKE UPDATE, DELETE, TRUNCATE ON internal."AuditLog" FROM huanyu_admin_api_group;
-- REVOKE UPDATE, DELETE, TRUNCATE ON internal."SupplierCost" FROM huanyu_admin_api_group;

-- Verification queries to run after grants are applied:
-- SELECT has_schema_privilege('huanyu_public_api_login', 'internal', 'USAGE'); -- must be false
-- SELECT has_table_privilege('huanyu_public_api_login', 'internal."SupplierCost"', 'SELECT'); -- must be false
-- SELECT grantee, table_schema, table_name, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE grantee IN ('huanyu_public_api_login', 'huanyu_admin_api_login');
