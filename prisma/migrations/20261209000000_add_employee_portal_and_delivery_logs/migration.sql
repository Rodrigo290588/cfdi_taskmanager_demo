DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PayrollDeliveryAction') THEN
    CREATE TYPE "PayrollDeliveryAction" AS ENUM (
      'VIEW_DETAIL',
      'DOWNLOAD_XML',
      'DOWNLOAD_PDF',
      'DOWNLOAD_ZIP'
    );
  END IF;
END
$$;

ALTER TABLE "members"
  ADD COLUMN IF NOT EXISTS "employee_rfc" TEXT,
  ADD COLUMN IF NOT EXISTS "employee_name" TEXT;

CREATE INDEX IF NOT EXISTS "members_org_employee_rfc_idx"
  ON "members" ("organization_id", "employee_rfc");

CREATE INDEX IF NOT EXISTS "payroll_receipts_org_fecha_pago_idx"
  ON "payroll_receipts" ("organization_id", "fecha_pago");

CREATE TABLE IF NOT EXISTS "payroll_receipt_delivery_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "company_id" TEXT,
  "issuer_rfc" TEXT,
  "payroll_receipt_id" TEXT,
  "uuid" TEXT,
  "employee_user_id" TEXT NOT NULL,
  "employee_member_id" TEXT NOT NULL,
  "employee_email" TEXT NOT NULL,
  "employee_rfc" TEXT NOT NULL,
  "action" "PayrollDeliveryAction" NOT NULL,
  "format" TEXT NOT NULL,
  "sat_status_snapshot" TEXT,
  "receipt_count" INTEGER NOT NULL DEFAULT 1,
  "period_label" TEXT,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payroll_receipt_delivery_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_receipt_delivery_logs_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_receipt_delivery_logs_employee_member_id_fkey"
    FOREIGN KEY ("employee_member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_receipt_delivery_logs_payroll_receipt_id_fkey"
    FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_org_created_idx"
  ON "payroll_receipt_delivery_logs" ("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_org_rfc_created_idx"
  ON "payroll_receipt_delivery_logs" ("organization_id", "employee_rfc", "created_at");

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_org_issuer_rfc_created_idx"
  ON "payroll_receipt_delivery_logs" ("organization_id", "issuer_rfc", "created_at");

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_org_uuid_created_idx"
  ON "payroll_receipt_delivery_logs" ("organization_id", "uuid", "created_at");

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_member_created_idx"
  ON "payroll_receipt_delivery_logs" ("employee_member_id", "created_at");

CREATE INDEX IF NOT EXISTS "payroll_delivery_logs_org_action_created_idx"
  ON "payroll_receipt_delivery_logs" ("organization_id", "action", "created_at");
