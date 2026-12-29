"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button, Input, Modal } from "@/app/components";
import { EmailPreview } from "@/app/components/EmailPreview";
import { RichTextEditor } from "@/app/components/RichTextEditor";
import { Select } from "@/app/components/Select";
import { modalFieldLabelClass } from "@/app/components/surface";
import { useSaveEmailTemplate } from "@/hooks";
import {
  EMAIL_TEMPLATE_KINDS,
  EMAIL_TEMPLATE_TOKENS,
  type EmailTemplate,
  type EmailTemplateFormValues,
  type EmailTemplateKind,
  emailTemplateInputSchema,
} from "@/lib/email-templates";

export type EmailTemplateEditorMode = "create" | "edit" | "duplicate";

type Props = {
  mode: EmailTemplateEditorMode;
  template: EmailTemplate | null;
  defaultKind: EmailTemplateKind;
  onClose: () => void;
};

const KIND_LABEL_KEYS = {
  INVOICE: "kindInvoice",
  STORNO: "kindStorno",
  REMINDER_1: "kindReminder1",
  REMINDER_2: "kindReminder2",
  REMINDER_3: "kindReminder3",
} as const satisfies Record<EmailTemplateKind, string>;

export function EmailTemplateEditorModal({
  mode,
  template,
  defaultKind,
  onClose,
}: Props) {
  const t = useTranslations("organization.emailTemplates");
  const isCustomEdit =
    mode === "edit" && template?.source === "custom" ? template.id : undefined;
  const save = useSaveEmailTemplate(isCustomEdit);
  const [showPreview, setShowPreview] = useState(false);

  const initialName =
    template === null
      ? ""
      : mode === "duplicate"
        ? `${template.name} (Kopie)`
        : template.name;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EmailTemplateFormValues>({
    resolver: zodResolver(emailTemplateInputSchema),
    defaultValues: {
      name: initialName,
      kind: template?.kind ?? defaultKind,
      subject: template?.subject ?? "",
      bodyHtml: template?.bodyHtml ?? "",
    },
  });

  const bodyHtml = watch("bodyHtml") ?? "";
  const subject = watch("subject") ?? "";

  const onSubmit = handleSubmit((values) => {
    save.mutate(values, { onSuccess: () => onClose() });
  });

  const title =
    mode === "edit"
      ? t("editTitle")
      : mode === "duplicate"
        ? t("duplicateTitle")
        : t("createTitle");

  return (
    <Modal
      title={title}
      closeLabel={t("close")}
      closeDisabled={save.isPending}
      onClose={onClose}
      size="2xl"
      bodyClassName="min-h-0 flex-1 overflow-y-auto"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={save.isPending}
          >
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form="email-template-form"
            loading={save.isPending}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <form
        id="email-template-form"
        onSubmit={onSubmit}
        className="space-y-5 p-4 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="template-name"
            name="name"
            label={t("name")}
            register={register}
            errors={errors}
            labelBg={modalFieldLabelClass}
          />
          <Select
            id="template-kind"
            label={t("kind")}
            labelBg={modalFieldLabelClass}
            options={EMAIL_TEMPLATE_KINDS.map((kind) => ({
              label: t(KIND_LABEL_KEYS[kind]),
              value: kind,
            }))}
            errorMessage={errors.kind?.message}
            {...register("kind")}
          />
        </div>

        <Input
          id="template-subject"
          name="subject"
          label={t("subject")}
          register={register}
          errors={errors}
          labelBg={modalFieldLabelClass}
        />

        <RichTextEditor
          id="template-bodyHtml"
          label={t("body")}
          value={bodyHtml}
          onChange={(html) =>
            setValue("bodyHtml", html, {
              shouldValidate: Boolean(errors.bodyHtml),
              shouldDirty: true,
            })
          }
          error={errors.bodyHtml?.message}
          disabled={save.isPending}
        />

        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300">
          <p className="font-medium text-gray-700 dark:text-gray-200">
            {t("tokensTitle")}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EMAIL_TEMPLATE_TOKENS.map((token) => (
              <code
                key={token}
                className="rounded bg-gray-200 px-1.5 py-0.5 font-mono text-[11px] text-gray-800 dark:bg-gray-700 dark:text-gray-100"
              >
                {`{{${token}}}`}
              </code>
            ))}
          </div>
          <p className="mt-2">{t("tokensHint")}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowPreview((value) => !value)}
          >
            {showPreview ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
            {showPreview ? t("hidePreview") : t("showPreview")}
          </Button>
        </div>

        {showPreview && (
          <EmailPreview
            title={t("previewTitle")}
            subject={subject}
            bodyHtml={bodyHtml}
          />
        )}
      </form>
    </Modal>
  );
}
