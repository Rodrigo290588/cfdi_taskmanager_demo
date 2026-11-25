-- Keep fresh databases aligned with the AI chat permissions already in the Prisma schema.
ALTER TABLE "custom_roles"
  ADD COLUMN IF NOT EXISTS "can_use_ai_chat" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "members"
  ADD COLUMN IF NOT EXISTS "can_use_ai_chat" BOOLEAN NOT NULL DEFAULT false;
