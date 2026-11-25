-- Recovery migration: download routine logs depend on the pre-existing SAT request table.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'RequestStatus'
  ) THEN
    CREATE TYPE "RequestStatus" AS ENUM (
      'SOLICITADO',
      'EN_PROCESO',
      'TERMINADO',
      'ERROR',
      'RECHAZADO',
      'VENCIDO',
      'COMPLETADO'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.mass_download_requests') IS NULL THEN
    CREATE TABLE "mass_download_requests" (
      "id" TEXT NOT NULL,
      "company_id" TEXT NOT NULL,
      "start_date" TIMESTAMP(3),
      "end_date" TIMESTAMP(3),
      "receiver_rfc" TEXT,
      "issuer_rfc" TEXT NOT NULL,
      "requesting_rfc" TEXT NOT NULL,
      "request_type" TEXT NOT NULL,
      "retrieval_type" TEXT NOT NULL DEFAULT 'emitidos',
      "folio" TEXT,
      "voucher_type" TEXT,
      "status" TEXT NOT NULL DEFAULT 'Todos',
      "request_status" "RequestStatus" NOT NULL DEFAULT 'SOLICITADO',
      "sat_package_id" TEXT,
      "sat_message" TEXT,
      "error_log" JSONB,
      "package_ids" JSONB,
      "verification_attempts" INTEGER NOT NULL DEFAULT 0,
      "next_check" TIMESTAMP(3),
      "third_party_rfc" TEXT,
      "complement" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      "import_progress" INTEGER DEFAULT 0,
      "import_status" TEXT,
      "total_imported" INTEGER DEFAULT 0,
      "total_to_import" INTEGER DEFAULT 0,
      CONSTRAINT "mass_download_requests_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "mass_download_requests_company_id_fkey"
        FOREIGN KEY ("company_id") REFERENCES "companies"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE INDEX "mass_download_requests_company_id_idx"
      ON "mass_download_requests" ("company_id");
  END IF;
END $$;
