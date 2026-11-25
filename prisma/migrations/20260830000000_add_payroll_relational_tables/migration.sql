-- Recovery migration: the payroll relational model must exist before its materialized views.
-- Existing environments already containing payroll_receipts are intentionally left unchanged.
DO $$
BEGIN
  IF to_regclass('public.payroll_receipts') IS NULL THEN
    CREATE TABLE "payroll_receipts" (
      "id" TEXT NOT NULL,
      "invoice_id" TEXT,
      "sat_invoice_id" TEXT,
      "organization_id" TEXT NOT NULL,
      "company_id" TEXT NOT NULL,
      "fiscal_entity_id" TEXT NOT NULL,
      "uuid" TEXT NOT NULL,
      "version" TEXT NOT NULL DEFAULT '1.2',
      "tipo_nomina" TEXT NOT NULL,
      "fecha_pago" DATE NOT NULL,
      "fecha_inicial_pago" DATE NOT NULL,
      "fecha_final_pago" DATE NOT NULL,
      "num_dias_pagados" DECIMAL(10,2) NOT NULL,
      "fecha_emision" TIMESTAMP(3) NOT NULL,
      "departamento" TEXT,
      "clabe" TEXT,
      "banco" TEXT,
      "total_percepciones" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "total_deducciones" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "total_otros_pagos" DECIMAL(18,6),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_receipts_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_receipts_invoice_id_key" UNIQUE ("invoice_id"),
      CONSTRAINT "payroll_receipts_sat_invoice_id_key" UNIQUE ("sat_invoice_id"),
      CONSTRAINT "payroll_receipts_uuid_key" UNIQUE ("uuid"),
      CONSTRAINT "payroll_receipts_invoice_id_fkey"
        FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "payroll_receipts_sat_invoice_id_fkey"
        FOREIGN KEY ("sat_invoice_id") REFERENCES "sat_invoices"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_receptors" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "rfc" TEXT NOT NULL,
      "nombre" TEXT NOT NULL,
      "curp" TEXT,
      "nss" TEXT,
      "fecha_inicio_rel_laboral" DATE,
      "antiguedad" INTEGER,
      "tipo_contrato" TEXT,
      "sindicalizado" TEXT,
      "tipo_jornada" TEXT,
      "tipo_regimen" TEXT,
      "num_empleado" TEXT,
      "departamento" TEXT,
      "puesto" TEXT,
      "riesgo_puesto" TEXT,
      "periodicidad_pago" TEXT,
      "salario_base_cot_apor" DECIMAL(18,6),
      "salario_diario_integrado" DECIMAL(18,6),
      "clave_ent_fed" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_receptors_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_receptors_payroll_receipt_id_key" UNIQUE ("payroll_receipt_id"),
      CONSTRAINT "payroll_receptors_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_subcontrataciones" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "rfc_labora" TEXT NOT NULL,
      "porcentaje_tiempo" DECIMAL(8,4) NOT NULL,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_subcontrataciones_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_subcontrataciones_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_percepciones" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "tipo_percepcion" TEXT NOT NULL,
      "clave" TEXT,
      "concepto" TEXT NOT NULL,
      "importe_gravado" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "importe_exento" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_percepciones_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_percepciones_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_horas_extra" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "dias" INTEGER NOT NULL,
      "tipo_horas" TEXT NOT NULL,
      "horas_extra" DECIMAL(10,2) NOT NULL,
      "importe_pagado" DECIMAL(18,6) NOT NULL,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_horas_extra_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_horas_extra_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_acciones_o_titulos" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "valor_mercado" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "precio_al_otorgarse" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_acciones_o_titulos_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_acciones_o_titulos_payroll_receipt_id_key" UNIQUE ("payroll_receipt_id"),
      CONSTRAINT "payroll_acciones_o_titulos_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_jubilacion_pension_retiro" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "total_una_parte" DECIMAL(18,6) DEFAULT 0,
      "total_en_partes" DECIMAL(18,6) DEFAULT 0,
      "ingreso_acumulable" DECIMAL(18,6) DEFAULT 0,
      "ingreso_no_acumulable" DECIMAL(18,6) DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_jubilacion_pension_retiro_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_jubilacion_pension_retiro_payroll_receipt_id_key" UNIQUE ("payroll_receipt_id"),
      CONSTRAINT "payroll_jubilacion_pension_retiro_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_separacion_indemnizacion" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "total_pagado" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "num_anios_servicio" DECIMAL(8,2),
      "ingreso_acumulable" DECIMAL(18,6) DEFAULT 0,
      "ingreso_no_acumulable" DECIMAL(18,6) DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_separacion_indemnizacion_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_separacion_indemnizacion_payroll_receipt_id_key" UNIQUE ("payroll_receipt_id"),
      CONSTRAINT "payroll_separacion_indemnizacion_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_deducciones" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "tipo_deduccion" TEXT NOT NULL,
      "clave" TEXT,
      "concepto" TEXT NOT NULL,
      "importe" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_deducciones_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_deducciones_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_otros_pagos" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "tipo_otro_pago" TEXT NOT NULL,
      "clave" TEXT,
      "concepto" TEXT NOT NULL,
      "importe" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "subsidio_causado" DECIMAL(18,6) DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_otros_pagos_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_otros_pagos_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_subsidio_al_empleo" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "subsidio_causado" DECIMAL(18,6) NOT NULL DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_subsidio_al_empleo_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_subsidio_al_empleo_payroll_receipt_id_key" UNIQUE ("payroll_receipt_id"),
      CONSTRAINT "payroll_subsidio_al_empleo_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE TABLE "payroll_incapacidades" (
      "id" TEXT NOT NULL,
      "payroll_receipt_id" TEXT NOT NULL,
      "incapacidad" INTEGER NOT NULL,
      "tipo_incapacidad" TEXT NOT NULL,
      "num_dias" DECIMAL(10,2) NOT NULL,
      "importe_monetario" DECIMAL(18,6) DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "payroll_incapacidades_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "payroll_incapacidades_payroll_receipt_id_fkey"
        FOREIGN KEY ("payroll_receipt_id") REFERENCES "payroll_receipts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );

    CREATE INDEX "payroll_receipts_org_company_date_dept_idx"
      ON "payroll_receipts" ("organization_id", "company_id", "fecha_pago", "departamento");
    CREATE INDEX "payroll_receipts_org_entity_tipo_date_idx"
      ON "payroll_receipts" ("organization_id", "fiscal_entity_id", "tipo_nomina", "fecha_pago");
    CREATE INDEX "payroll_receipts_company_emision_pago_idx"
      ON "payroll_receipts" ("company_id", "fecha_emision", "fecha_pago");
    CREATE INDEX "payroll_receipts_dept_date_idx"
      ON "payroll_receipts" ("departamento", "fecha_pago");
    CREATE INDEX "payroll_receptor_rfc_antiguedad_idx"
      ON "payroll_receptors" ("rfc", "fecha_inicio_rel_laboral");
    CREATE INDEX "payroll_receptor_dept_contrato_idx"
      ON "payroll_receptors" ("departamento", "tipo_contrato");
    CREATE INDEX "payroll_receptor_jornada_regimen_idx"
      ON "payroll_receptors" ("tipo_jornada", "tipo_regimen");
    CREATE INDEX "payroll_receptor_curp_idx" ON "payroll_receptors" ("curp");
    CREATE INDEX "payroll_subcontratacion_receipt_idx"
      ON "payroll_subcontrataciones" ("payroll_receipt_id");
    CREATE INDEX "payroll_percepcion_receipt_tipo_idx"
      ON "payroll_percepciones" ("payroll_receipt_id", "tipo_percepcion");
    CREATE INDEX "payroll_percepcion_tipo_concepto_idx"
      ON "payroll_percepciones" ("tipo_percepcion", "concepto");
    CREATE INDEX "payroll_horasextra_receipt_tipo_idx"
      ON "payroll_horas_extra" ("payroll_receipt_id", "tipo_horas");
    CREATE INDEX "payroll_horasextra_tipo_idx" ON "payroll_horas_extra" ("tipo_horas");
    CREATE INDEX "payroll_deduccion_receipt_tipo_idx"
      ON "payroll_deducciones" ("payroll_receipt_id", "tipo_deduccion");
    CREATE INDEX "payroll_deduccion_tipo_concepto_idx"
      ON "payroll_deducciones" ("tipo_deduccion", "concepto");
    CREATE INDEX "payroll_otro_pago_receipt_tipo_idx"
      ON "payroll_otros_pagos" ("payroll_receipt_id", "tipo_otro_pago");
    CREATE INDEX "payroll_otro_pago_tipo_idx" ON "payroll_otros_pagos" ("tipo_otro_pago");
    CREATE INDEX "payroll_incapacidad_receipt_tipo_idx"
      ON "payroll_incapacidades" ("payroll_receipt_id", "tipo_incapacidad");
    CREATE INDEX "payroll_incapacidad_tipo_idx" ON "payroll_incapacidades" ("tipo_incapacidad");
  END IF;
END $$;
