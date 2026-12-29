"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, FileText, Mail, Paperclip, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/app/components/Button";
import { EmailPreview } from "@/app/components/EmailPreview";
import Modal from "@/app/components/Modal";
import { RichTextEditor } from "@/app/components/RichTextEditor";
import { Select } from "@/app/components/Select";
import { modalFieldLabelClass } from "@/app/components/surface";
import {
  type EmailFormValues,
  emailSchema,
  useAuth,
  useEmailTemplates,
  useSendEmail,
} from "@/hooks";
import {
  buildEmailTemplateVariables,
  getEmailTemplateKind,
  getSystemTemplate,
  renderEmailTemplate,
  SYSTEM_EMAIL_TEMPLATES,
  SYSTEM_TEMPLATE_IDS,
} from "@/lib/email-templates";
import type { Invoice } from "../helpers";
import { EmailFields } from "./EmailFields";
import { EmailStepper } from "./EmailStepper";

export function SendEmailModal({
  invoice,
  type = "invoice", // "invoice" | "reminder"
  level = 1,
  isOpen,
  onClose,
}: {
  invoice: Invoice;
  type: "invoice" | "reminder";
  level?: 1 | 2 | 3;
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("invoicesList.sendEmail");
  const { orgName } = useAuth();

  const activeStepIndex = type === "invoice" ? 0 : level;

  const reminderLevel = type === "reminder" ? level : undefined;

  const templateKind = getEmailTemplateKind(invoice, type, reminderLevel);

  const { data: templateData } = useEmailTemplates();
  const templatesForKind = useMemo(() => {
    const custom = (templateData?.templates ?? []).filter(
      (template) =>
        template.source === "custom" && template.kind === templateKind,
    );
    return [
      ...SYSTEM_EMAIL_TEMPLATES.filter(
        (template) => template.kind === templateKind,
      ),
      ...custom,
    ];
  }, [templateData, templateKind]);

  const variables = useMemo(
    () => buildEmailTemplateVariables(invoice, templateKind, orgName ?? ""),
    [invoice, templateKind, orgName],
  );

  const { mutate, isPending } = useSendEmail(invoice.id, type, reminderLevel);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    () => SYSTEM_TEMPLATE_IDS[templateKind],
  );
  const [showPreview, setShowPreview] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { to: "", subject: "", html: "" },
  });

  const subjectValue = watch("subject") ?? "";
  const htmlValue = watch("html") ?? "";

  const appliedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      appliedKey.current = null;
      return;
    }
    // `variables` changes when the organization name finishes loading. Apply
    // that only while the form is untouched, so a late response cannot wipe
    // what the user already typed; a new document or purpose always resets.
    const key = `${invoice.id}:${templateKind}`;
    if (appliedKey.current === key && isDirty) return;
    appliedKey.current = key;

    const defaultTemplate = getSystemTemplate(templateKind);
    const rendered = renderEmailTemplate(defaultTemplate, variables);
    setSelectedTemplateId(defaultTemplate.id);
    setShowPreview(false);
    reset({
      to: invoice.customerEmail || "",
      subject: rendered.subject,
      html: rendered.bodyHtml,
    });
  }, [isOpen, invoice, templateKind, variables, isDirty, reset]);

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const template =
      templatesForKind.find((item) => item.id === templateId) ??
      getSystemTemplate(templateKind);
    const rendered = renderEmailTemplate(template, variables);
    setValue("subject", rendered.subject, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("html", rendered.bodyHtml, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const onSubmit = (data: EmailFormValues) => {
    mutate(data, {
      onSuccess: () => onClose(),
    });
  };

  if (!isOpen) return null;

  return (
    <Modal
      title={
        <span className="flex items-center gap-2">
          <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
          {type === "invoice" ? t("sendInvoice") : t("sendDunning")}
        </span>
      }
      closeLabel={t("close")}
      closeDisabled={isPending}
      onClose={onClose}
      size="xl"
      bodyClassName="min-h-0 flex-1 overflow-y-auto"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isPending}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" form="send-email-form" loading={isPending}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {t("send")}
          </Button>
        </>
      }
    >
      <EmailStepper
        activeStepIndex={activeStepIndex}
        invoiceSentAt={invoice.invoiceSentAt}
        lastReminderLevel={invoice.lastReminderLevel}
      />

      <form id="send-email-form" onSubmit={handleSubmit(onSubmit)}>
        <div className="px-4 pt-4 sm:px-6 sm:pt-6">
          <Select
            id="templateId"
            label={t("template")}
            labelBg={modalFieldLabelClass}
            value={selectedTemplateId}
            disabled={isPending}
            onChange={(event) => handleTemplateChange(event.target.value)}
            options={templatesForKind.map((template) => ({
              value: template.id,
              label:
                template.source === "custom"
                  ? `${template.name} (${t("customTemplateSuffix")})`
                  : template.name,
            }))}
          />
        </div>

        <EmailFields register={register} errors={errors}>
          <Controller
            control={control}
            name="html"
            render={({ field, fieldState }) => (
              <RichTextEditor
                id="html"
                label={t("message")}
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
                disabled={isPending}
              />
            )}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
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
              subject={subjectValue}
              bodyHtml={htmlValue}
            />
          )}
        </EmailFields>

        <div className="mx-4 mb-4 flex items-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-3 sm:mx-6 sm:mb-6 dark:border-gray-700 dark:bg-gray-900">
          <div className="rounded-lg border border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-gray-800">
            <FileText
              className="h-5 w-5 text-gray-900 dark:text-gray-100"
              aria-hidden="true"
            />
          </div>
          <div className="flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-900 dark:text-gray-100">
              {type === "invoice"
                ? `invoice-${invoice.invoiceNumber}.pdf`
                : `${level === 1 ? "zahlungserinnerung" : `mahnung-${level - 1}`}-${invoice.invoiceNumber}.pdf`}
            </p>
            <p className="text-[10px] text-gray-600 dark:text-gray-300">
              {t("attached")}
            </p>
          </div>
          {level === 1 && type === "reminder" && (
            <div className="flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-900 dark:text-gray-100">
                {`kopie-invoice-${invoice.invoiceNumber}.pdf`}
              </p>
              <p className="text-[10px] text-gray-600 dark:text-gray-300">
                {t("attached")}
              </p>
            </div>
          )}
          <Paperclip
            className="h-4 w-4 text-gray-500 dark:text-gray-400"
            aria-hidden="true"
          />
        </div>
      </form>
    </Modal>
  );
}
