import {
  Banknote,
  Bell,
  Clock,
  Eye,
  FileCode,
  FileText,
  Mail,
  Pencil,
  Square,
  SquareCheckBig,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { getReminderState } from "@/lib/invoice-overdue";
import type { InvoiceItem } from "@/lib/zod-schema";

export type Invoice = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  total: number;
  createdAt: string;
  items: InvoiceItem[];
  status: "OPEN" | "PAID" | "ISSUED" | "CANCELLED";
  documentType: "INVOICE" | "STORNO";
  paidAtIssue: boolean;
  /** Bookkeeping only: the day the money of a storno went back (Phase 11). */
  refundedAt: string | null;
  stornoOf: {
    id: string;
    invoiceNumber: string;
    /** Whether the original invoice was paid, i.e. whether there is money to return. */
    isPaid: boolean;
  } | null;
  stornos: { id: string; invoiceNumber: string }[];
  customerNumber: string;
  overduePaymentLevel: number | null;
  customerEmail: string;
  lastSentAt: string | null;
  invoiceSentAt: string | null;
  dispatchedAt: string | null;
  dispatchChannel: "EMAIL" | "POST" | null;
  lastReminderLevel: 0 | 1 | 2 | 3;
  firstReminderSentAt: string | null;
  secondReminderSentAt: string | null;
  thirdReminderSentAt: string | null;
  deliveryMethod: "EMAIL" | "POST";
  /** Whether this document was issued as an e-invoice (frozen with the snapshot). */
  eInvoiceEnabled: boolean;
  /** An untouched draft: not dispatched, not archived, not stornoed, still open. */
  editable: boolean;
  /** The newest draft whose number can still be taken back by deleting it. */
  deletable: boolean;
};

export type ActionT = (
  key: string,
  params?: Record<string, string | number>,
) => string;

type MahnungOptionsMap = Record<number, { title: string; color: string }>;

export function buildMahnungOptions(t: ActionT): MahnungOptionsMap {
  return {
    1: { title: t("reminderPdf"), color: "text-blue-500" },
    2: { title: t("firstDunningPdf"), color: "text-orange-500" },
    3: { title: t("secondDunningPdf"), color: "text-red-500" },
  };
}

function getAvailableMahnungLevel(invoice: Invoice) {
  if (invoice.documentType !== "INVOICE") return null;
  if (invoice.status !== "OPEN") return null;

  if (!invoice.invoiceSentAt) return "send_invoice";

  const state = getReminderState(invoice);
  if (!state) return "send_invoice";
  if (state.currentLevel >= 3) return "inkasso_ready";
  if (state.nextLevelDue) return state.currentLevel + 1;

  return {
    status: "waiting" as const,
    daysLeft: state.daysToWait - state.daysSinceLastAction,
  };
}

export function getInvoiceActions({
  inv,
  downloadInvoice,
  downloadXml,
  downloadReminder,
  setEmailModalConfig,
  onPreview,
  onEditDraft,
  onDeleteInvoice,
  onDispatchPost,
  onCreateStorno,
  onSetRefund,
  togglePaid,
  canSendEmail,
  t,
}: {
  inv: Invoice;
  downloadInvoice: (id: string) => void;
  downloadXml: (id: string, invoiceNumber?: string) => void;
  downloadReminder: (id: string, level: number) => void;
  setEmailModalConfig: (config: {
    invoice: Invoice;
    type: "invoice" | "reminder";
    level?: number;
  }) => void;
  onPreview: (id: string) => void;
  onEditDraft: (invoice: Invoice) => void;
  onDeleteInvoice: (invoice: Invoice) => void;
  onDispatchPost: (id: string) => void;
  onCreateStorno: (invoice: Invoice) => void;
  onSetRefund: (invoice: Invoice) => void;
  togglePaid: { mutate: (data: { id: string; current: boolean }) => void };
  canSendEmail: boolean;
  t: ActionT;
}) {
  const MAHNUNG_OPTIONS: MahnungOptionsMap = buildMahnungOptions(t);
  const actions = [];

  actions.push({
    id: `${inv.id}-preview`,
    text: t("preview"),
    node: (
      <span className="flex items-center">
        <Eye className="w-4 h-4 mr-2" />
        <span>{t("preview")}</span>
      </span>
    ),
    onClick: () => onPreview(inv.id),
  });

  // A draft that has not left the house can be changed in place
  // (docs/rechnungskorrektur.md §5); once dispatched it is immutable.
  if (inv.editable) {
    actions.push({
      id: `${inv.id}-edit`,
      text: t("edit"),
      node: (
        <span className="flex items-center">
          <Pencil className="w-4 h-4 mr-2" />
          <span>{t("edit")}</span>
        </span>
      ),
      onClick: () => onEditDraft(inv),
    });
  }

  // Only the newest draft can be deleted: taking its number back keeps the run
  // gapless, which stops working as soon as a newer invoice exists.
  if (inv.deletable) {
    actions.push({
      id: `${inv.id}-delete`,
      text: t("deleteInvoice"),
      node: (
        <span className="flex items-center text-red-600 dark:text-red-400">
          <Trash2 className="w-4 h-4 mr-2" />
          <span>{t("deleteInvoice")}</span>
        </span>
      ),
      onClick: () => onDeleteInvoice(inv),
    });
  }

  const isPaid = inv.status === "PAID";

  if (inv.documentType === "INVOICE" && inv.status !== "CANCELLED") {
    if (!inv.paidAtIssue) {
      actions.push({
        id: `${inv.id}-toggle`,
        text: isPaid ? t("setOpen") : t("setPaid"),
        node: (
          <span className="flex items-center">
            {isPaid ? (
              <Square className="w-4 h-4 mr-2" />
            ) : (
              <SquareCheckBig className="w-4 h-4 mr-2" />
            )}
            <span>{isPaid ? t("setOpen") : t("setPaid")}</span>
          </span>
        ),
        onClick: () => togglePaid.mutate({ id: inv.id, current: isPaid }),
      });
    }

    actions.push({
      id: `${inv.id}-storno`,
      text: t("storno"),
      node: (
        <span className="flex items-center">
          <Undo2 className="w-4 h-4 mr-2" />
          <span>{t("storno")}</span>
        </span>
      ),
      onClick: () => onCreateStorno(inv),
    });
  }

  // A storno document keeps the original untouched; offer its PDF explicitly.
  const sourceInvoice = inv.stornoOf;
  if (inv.documentType === "STORNO" && sourceInvoice) {
    actions.push({
      id: `${inv.id}-original-pdf`,
      text: t("originalPdf"),
      node: (
        <span className="flex items-center">
          <FileText className="w-4 h-4 mr-2" />
          <span>{t("originalPdf")}</span>
        </span>
      ),
      onClick: () => downloadInvoice(sourceInvoice.id),
    });

    // Only money that was received can go back; the date is bookkeeping only
    // (Phase 11) and never changes the archived document.
    if (sourceInvoice.isPaid) {
      const label = inv.refundedAt ? t("editRefundDate") : t("recordRefund");

      actions.push({
        id: `${inv.id}-refund`,
        text: label,
        node: (
          <span className="flex items-center">
            <Banknote className="w-4 h-4 mr-2" />
            <span>{label}</span>
          </span>
        ),
        onClick: () => onSetRefund(inv),
      });
    }
  }

  // The reversed invoice can open every correction document that belongs to it.
  if (inv.documentType === "INVOICE") {
    for (const storno of inv.stornos) {
      actions.push({
        id: `${inv.id}-storno-pdf-${storno.id}`,
        text: t("stornoDocumentPdf", { number: storno.invoiceNumber }),
        node: (
          <span className="flex items-center">
            <FileText className="w-4 h-4 mr-2" />
            <span>
              {t("stornoDocumentPdf", { number: storno.invoiceNumber })}
            </span>
          </span>
        ),
        onClick: () => downloadInvoice(storno.id),
      });
    }
  }

  actions.push({
    id: `${inv.id}-download`,
    text: inv.documentType === "STORNO" ? t("stornoPdf") : t("pdf"),
    node: (
      <span className="flex items-center">
        <FileText className="w-4 h-4 mr-2" />
        <span>{inv.documentType === "STORNO" ? t("stornoPdf") : t("pdf")}</span>
        <span
          className={`ml-2 w-3 h-3 rounded-full ${inv.dispatchedAt ? "bg-green-500" : "bg-orange-400 animate-pulse"}`}
          title={inv.dispatchedAt ? t("statusSent") : t("statusDraft")}
        />
      </span>
    ),
    onClick: () => downloadInvoice(inv.id),
  });

  // The XML is the machine-readable copy; for a cancelled document it would be a
  // document the buyer cannot book, so it is not offered. A document issued while
  // the company had no e-invoicing has no XML to hand out either.
  if (inv.status !== "CANCELLED" && inv.eInvoiceEnabled) {
    const isStorno = inv.documentType === "STORNO";
    const label = isStorno ? t("stornoEinvoiceXml") : t("einvoiceXml");

    actions.push({
      id: `${inv.id}-einvoice`,
      text: label,
      node: (
        <span className="flex items-center">
          <FileCode className="w-4 h-4 mr-2" />
          <span>{label}</span>
        </span>
      ),
      onClick: () => downloadXml(inv.id, inv.invoiceNumber),
    });
  }

  const canEmailInvoice =
    canSendEmail &&
    inv.documentType === "INVOICE" &&
    inv.status !== "CANCELLED" &&
    inv.deliveryMethod === "EMAIL" &&
    Boolean(inv.customerEmail) &&
    inv.dispatchChannel !== "POST" &&
    !inv.dispatchedAt;

  if (canEmailInvoice) {
    actions.push({
      id: `${inv.id}-email`,
      text: t("email"),
      node: (
        <span className="flex items-center">
          <Mail className="w-4 h-4 mr-2" />
          <span>{t("email")}</span>
        </span>
      ),
      onClick: () => setEmailModalConfig({ invoice: inv, type: "invoice" }),
    });
  }

  // Email works, but the user may deliberately print instead. Without this the
  // document would stay undispatched and could be emailed later as well.
  if (
    canSendEmail &&
    inv.documentType === "INVOICE" &&
    inv.status !== "CANCELLED" &&
    inv.deliveryMethod === "EMAIL" &&
    !inv.dispatchedAt
  ) {
    actions.push({
      id: `${inv.id}-dispatch-post`,
      text: t("dispatchPost"),
      node: (
        <span className="flex items-center">
          <FileText className="w-4 h-4 mr-2" />
          <span>{t("dispatchPost")}</span>
        </span>
      ),
      onClick: () => onDispatchPost(inv.id),
    });
  }

  if (inv.overduePaymentLevel) {
    for (let l = 1; l <= inv.overduePaymentLevel; l++) {
      const isSent =
        (l === 1 && inv.firstReminderSentAt) ||
        (l === 2 && inv.secondReminderSentAt) ||
        (l === 3 && inv.thirdReminderSentAt);

      actions.push({
        id: `${inv.id}-dl-reminder-${l}`,
        text: MAHNUNG_OPTIONS[l].title,
        node: (
          <span className="flex items-center">
            <Bell className={`w-4 h-4 mr-2 ${MAHNUNG_OPTIONS[l].color}`} />
            <span>{MAHNUNG_OPTIONS[l].title}</span>
            {canSendEmail && (
              <span
                className={`ml-2 w-3 h-3 rounded-full ${isSent ? "bg-green-500" : "bg-orange-400 animate-pulse"}`}
                title={isSent ? t("statusSent") : t("statusDraft")}
              />
            )}
          </span>
        ),
        onClick: () => downloadReminder(inv.id, l),
      });
    }
  }

  if (canSendEmail) {
    const nextAction = getAvailableMahnungLevel(inv);

    if (typeof nextAction === "number") {
      const reminderLabel =
        nextAction === 1 ? t("reminder") : `${nextAction - 1}. ${t("dunning")}`;
      actions.push({
        id: `${inv.id}-send-reminder-${nextAction}`,
        text: `${reminderLabel} ${t("send")}`,
        node: (
          <span className="flex items-center font-bold">
            <Bell className="w-4 h-4 mr-2 text-orange-500" />
            <span>{`${reminderLabel} ${t("send")}`}</span>
          </span>
        ),
        onClick: () =>
          setEmailModalConfig({
            invoice: inv,
            type: "reminder",
            level: nextAction,
          }),
      });
    } else if (
      nextAction &&
      typeof nextAction === "object" &&
      nextAction.status === "waiting"
    ) {
      const daysLeft = nextAction.daysLeft;
      const daysText =
        daysLeft === 1
          ? t("waitingOneDay")
          : t("waitingDays", { days: daysLeft });

      actions.push({
        id: `${inv.id}-waiting`,
        text: t("waiting", { days: daysLeft }),
        node: (
          <span className="flex items-center text-slate-400 cursor-not-allowed">
            <Clock className="w-4 h-4 mr-2" />
            <span className="text-xs">
              {t("deadlineFor")}{" "}
              {inv.lastReminderLevel === 0
                ? t("reminder")
                : `${inv.lastReminderLevel}. ${t("dunning")}`}{" "}
              {daysText}
            </span>
          </span>
        ),
        onClick: () => toast.error(t("deadlineToast", { days: daysLeft })),
      });
    }
  }

  return actions;
}
