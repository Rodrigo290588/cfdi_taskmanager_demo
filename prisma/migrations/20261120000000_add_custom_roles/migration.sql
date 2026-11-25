-- Recovery migration: custom roles are referenced by members, company access and AI permissions.
CREATE TABLE IF NOT EXISTS "custom_roles" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "can_view_emission" BOOLEAN NOT NULL DEFAULT true,
  "can_view_reception" BOOLEAN NOT NULL DEFAULT true,
  "can_view_payroll" BOOLEAN NOT NULL DEFAULT true,
  "can_view_sat_portal" BOOLEAN NOT NULL DEFAULT true,
  "can_view_mass_downloads" BOOLEAN NOT NULL DEFAULT true,
  "can_manage_org" BOOLEAN NOT NULL DEFAULT false,
  "granular_permissions" JSONB DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "custom_roles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "custom_roles_organization_id_name_key" UNIQUE ("organization_id", "name"),
  CONSTRAINT "custom_roles_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "members"
  ADD COLUMN IF NOT EXISTS "custom_role_id" TEXT,
  ADD COLUMN IF NOT EXISTS "granular_permissions" JSONB DEFAULT '{}';

ALTER TABLE "company_access"
  ADD COLUMN IF NOT EXISTS "custom_role_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'members_custom_role_id_fkey'
  ) THEN
    ALTER TABLE "members"
      ADD CONSTRAINT "members_custom_role_id_fkey"
      FOREIGN KEY ("custom_role_id") REFERENCES "custom_roles"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'company_access_custom_role_id_fkey'
  ) THEN
    ALTER TABLE "company_access"
      ADD CONSTRAINT "company_access_custom_role_id_fkey"
      FOREIGN KEY ("custom_role_id") REFERENCES "custom_roles"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
