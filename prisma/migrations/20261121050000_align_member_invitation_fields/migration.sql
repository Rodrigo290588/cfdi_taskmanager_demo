-- Preserve legacy invitation data while adding the fields used by the current member model.
ALTER TABLE "members"
  ADD COLUMN IF NOT EXISTS "invitation_token_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_name" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_rfc" TEXT;

CREATE INDEX IF NOT EXISTS "members_invitation_token_hash_idx"
  ON "members" ("invitation_token_hash");

CREATE INDEX IF NOT EXISTS "members_organization_id_provider_rfc_idx"
  ON "members" ("organization_id", "provider_rfc");
