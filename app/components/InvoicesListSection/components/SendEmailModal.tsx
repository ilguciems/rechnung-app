"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Mail, Paperclip, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/app/components/Button";
import Modal from "@/app/components/Modal";
import { type EmailFormValues, emailSchema, useSendEmail } from "@/hooks";
import { formatDate } from "@/lib/format-date";
import type { Invoice } from "../helpers";
import { EmailFields } from "./EmailFields";
import { EmailStepper } from "./EmailStepper";

const getDeadlineDate = (days: number = 14) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatDate(date);
};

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

  const activeStepIndex = type === "invoice" ? 0 : level;

  const nextLevel =
    type === "reminder"
      ? Math.min((invoice.lastReminderLevel || 0) + 1, 3)
      : undefined;

  const { mutate, isPending } = useSendEmail(invoice.id, type, nextLevel);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
  });

  useEffect(() => {
    if (isOpen) {
      const deadlineDate = getDeadlineDate();
      let subject = "";
      let message = "";

      if (type === "invoice") {
        const isStorno = invoice.documentType === "STORNO";
        const label = isStorno ? "Stornorechnung" : "Rechnung";

        subject = `${label} ${invoice.invoiceNumber}`;
        message = isStorno
          ? `Sehr geehrte(r) ${invoice.customerName},\n\nanbei erhalten Sie die Stornorechnung ${invoice.invoiceNumber}. Der Betrag wird erstattet.`
          : `Sehr geehrte(r) ${invoice.customerName},\n\nanbei erhalten Sie die Rechnung ${invoice.invoiceNumber}. Wir bitten um zeitnahe Begleichung.`;
      } else {
        switch (level) {
          case 1: // Zahlungserinnerung
            subject = `Zahlungserinnerung zur Rechnung ${invoice.invoiceNumber}`;
            message = `Sehr geehrte(r) ${invoice.customerName},\n\nsicherlich haben Sie übersehen, die Rechnung ${invoice.invoiceNumber} zu begleichen. Wir bitten Sie, dies in den nächsten Tagen nachzuholen.`;
            break;
          case 2: // 1. Mahnung
            subject = `1. Mahnung zur Rechnung ${invoice.invoiceNumber}`;
            message = `Sehr geehrte(r) ${invoice.customerName},\n\nleider konnten wir bisher keinen Zahlungseingang zur Rechnung ${invoice.invoiceNumber} feststellen. Bitte überweisen Sie den fälligen Betrag bis spätestens zum ${deadlineDate}.`;
            break;
          case 3: // 2. Mahnung / Letzte Mahnung
            subject = `LETZTE MAHNUNG zur Rechnung ${invoice.invoiceNumber}`;
            message = `Sehr geehrte(r) ${invoice.customerName},\n\nauf unsere bisherigen Mahnungen haben Sie nicht reagiert. Dies ist die letzte Mahnung. Sollte die Zahlung nicht bis zum ${deadlineDate} bei uns eingehen, sehen wir uns gezwungen, rechtliche Schritte einzuleiten.`;
            break;
        }
      }

      reset({
        to: invoice.customerEmail || "",
        subject: subject,
        message: message,
      });
    }
  }, [isOpen, invoice, type, level, reset]);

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
      size="lg"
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
            {!isPending && <Send className="h-4 w-4" aria-hidden="true" />}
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
        <EmailFields register={register} errors={errors} />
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
