-- Organization-owned custom e-mail templates. Ready-made templates stay in
-- code; this table only stores the editable copies, so there is no backfill.
CREATE TYPE "EmailTemplateKind" AS ENUM ('INVOICE', 'STORNO', 'REMINDER_1', 'REMINDER_2', 'REMINDER_3');

CREATE TABLE "email_template" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "EmailTemplateKind" NOT NULL,
    "subject" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_template_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_template_organizationId_name_key" ON "email_template"("organizationId", "name");

CREATE INDEX "email_template_organizationId_kind_idx" ON "email_template"("organizationId", "kind");

ALTER TABLE "email_template" ADD CONSTRAINT "email_template_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
