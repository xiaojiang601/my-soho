-- HUANYU GLOBAL M0.1 database hardening template.
-- Run only AFTER reviewing the generated Prisma migration against a staging database.
-- Table/column identifiers assume Prisma's current default PascalCase mapping.

CREATE SCHEMA IF NOT EXISTS internal;
REVOKE ALL ON SCHEMA internal FROM PUBLIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_migrate') THEN
    CREATE ROLE huanyu_migrate LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_app') THEN
    CREATE ROLE huanyu_app LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'huanyu_public_read') THEN
    CREATE ROLE huanyu_public_read LOGIN;
  END IF;
END $$;

-- Migration role: credentials are stored only in the deployment secret manager.
GRANT USAGE, CREATE ON SCHEMA public, internal TO huanyu_migrate;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, internal TO huanyu_migrate;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, internal TO huanyu_migrate;

-- Application service role. This role is server-side only, never exposed to Nuxt browser code.
GRANT USAGE ON SCHEMA public, internal TO huanyu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public, internal TO huanyu_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public, internal TO huanyu_app;

-- Public read role is deliberately NOT granted access to internal schema.
GRANT USAGE ON SCHEMA public TO huanyu_public_read;
REVOKE ALL ON SCHEMA internal FROM huanyu_public_read;
-- Do not grant SELECT on every public table: that would expose drafts, pending translations,
-- internal publication metadata and non-public files. Grant SELECT only on curated views.
-- Example after creating approved views:
-- GRANT SELECT ON public.public_product_listing_v TO huanyu_public_read;
-- GRANT SELECT ON public.public_product_detail_v TO huanyu_public_read;

-- Default privileges for future tables. Review grants whenever a new view/table is added.
ALTER DEFAULT PRIVILEGES IN SCHEMA internal
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO huanyu_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO huanyu_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA internal
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO huanyu_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO huanyu_app;

-- CHECK constraints (apply after Prisma creates the corresponding tables).
ALTER TABLE internal."SupplierProduct"
  ADD CONSTRAINT supplier_product_exactly_one_scope
  CHECK (
    ("modelId" IS NOT NULL AND "seriesId" IS NULL) OR
    ("modelId" IS NULL AND "seriesId" IS NOT NULL) OR
    ("modelId" IS NULL AND "seriesId" IS NULL)
  );

ALTER TABLE internal."SupplierCost"
  ADD CONSTRAINT supplier_cost_quantity_range
  CHECK ("minQuantity" > 0 AND ("maxQuantity" IS NULL OR "maxQuantity" > "minQuantity"));

ALTER TABLE internal."SupplierCost"
  ADD CONSTRAINT supplier_cost_validity_range
  CHECK ("effectiveTo" IS NULL OR "effectiveTo" > "effectiveFrom");

ALTER TABLE public."ProductRelation"
  ADD CONSTRAINT product_relation_no_self_reference
  CHECK ("sourceModelId" <> "targetModelId");

ALTER TABLE internal."QuoteLine"
  ADD CONSTRAINT quote_line_positive_values
  CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "lineTotal" >= 0);

-- NOTE: Cross-table type consistency (SupplierProduct.modelId/seriesId belongs to productTypeId),
-- attribute-definition/product-type consistency, category depth and cost approver separation
-- must also be enforced in NestJS transaction services. Add triggers only if concurrent write
-- paths or bulk imports make application-only validation insufficient.
