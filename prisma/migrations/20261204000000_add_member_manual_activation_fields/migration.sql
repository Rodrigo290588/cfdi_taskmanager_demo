DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ActivationMode') THEN
    CREATE TYPE "ActivationMode" AS ENUM ('EMAIL', 'MANUAL_CODE');
  END IF;
END
$$;

ALTER TABLE "members"
  ADD COLUMN IF NOT EXISTS "activation_mode" "ActivationMode" NOT NULL DEFAULT 'EMAIL',
  ADD COLUMN IF NOT EXISTS "activation_code_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "activation_code_expires_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "activation_code_attempts" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "members_activation_code_hash_idx"
  ON "members" ("activation_code_hash");
