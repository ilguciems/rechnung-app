-- Mark a custom template as the default for its purpose, and remember whether
-- the organization hid the built-in template in the send dialog.
ALTER TABLE "email_template" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "email_template_kind_setting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "EmailTemplateKind" NOT NULL,
    "systemHidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "email_template_kind_setting_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_template_kind_setting_organizationId_kind_key" ON "email_template_kind_setting"("organizationId", "kind");

ALTER TABLE "email_template_kind_setting" ADD CONSTRAINT "email_template_kind_setting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
