import type { InvoiceStatus, Prisma } from "@/app/generated/prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Days the customer gets before the next step of the Mahnwesen is due: the
 * first reminder after the payment term of 30 days, every later one after 14.
 */
export const FIRST_REMINDER_WAIT_DAYS = 30;
export const NEXT_REMINDER_WAIT_DAYS = 14;

type ReminderSource = {
  invoiceSentAt: Date | string | null;
  lastReminderLevel: number | null;
  firstReminderSentAt: Date | string | null;
  secondReminderSentAt: Date | string | null;
  thirdReminderSentAt: Date | string | null;
};

export type ReminderState = {
  /** Level already reached (0 = no reminder sent yet). */
  currentLevel: number;
  /** Days that have to pass after the last action before the next level is due. */
  daysToWait: number;
  /** Whole days since the last reminder, or since dispatch when none was sent. */
  daysSinceLastAction: number;
  /** Whether the next reminder level may be issued now. */
  nextLevelDue: boolean;
};

const toDate = (value: Date | string | null) =>
  value ? new Date(value) : null;

/** The last reminder sent to the customer, if any. */
export const getLastReminderSentAt = (invoice: ReminderSource) =>
  toDate(invoice.thirdReminderSentAt) ??
  toDate(invoice.secondReminderSentAt) ??
  toDate(invoice.firstReminderSentAt);

/**
 * Where the Mahnwesen stands: the level reached and how long the last reminder
 * (or the dispatch, before the first reminder) is ago. Null until the document
 * has left the house at all.
 */
export function getReminderState(
  invoice: ReminderSource,
  now: Date = new Date(),
): ReminderState | null {
  const lastAction =
    getLastReminderSentAt(invoice) ?? toDate(invoice.invoiceSentAt);

  if (!lastAction) return null;

  const currentLevel = invoice.lastReminderLevel ?? 0;
  const daysToWait =
    currentLevel === 0 ? FIRST_REMINDER_WAIT_DAYS : NEXT_REMINDER_WAIT_DAYS;
  const daysSinceLastAction = Math.floor(
    (now.getTime() - lastAction.getTime()) / DAY_MS,
  );

  return {
    currentLevel,
    daysToWait,
    daysSinceLastAction,
    nextLevelDue: currentLevel < 3 && daysSinceLastAction >= daysToWait,
  };
}

/**
 * The reminder level that is due for an open invoice, or null when nothing is
 * overdue. Once a reminder went out the invoice stays overdue — with the level
 * already reached while the customer still has time to pay.
 */
export function getOverduePaymentLevel(
  invoice: ReminderSource & { status: InvoiceStatus },
  now: Date = new Date(),
): number | null {
  if (invoice.status !== "OPEN") return null;

  const state = getReminderState(invoice, now);
  if (!state) return null;
  if (state.currentLevel >= 3) return 3;
  if (state.nextLevelDue) return state.currentLevel + 1;

  return state.currentLevel > 0 ? state.currentLevel : null;
}

/**
 * The same rule as `getOverduePaymentLevel` as a Prisma filter, so a list of
 * overdue invoices can be paged in the database.
 */
export function overdueInvoiceWhere(
  now: Date = new Date(),
): Prisma.InvoiceWhereInput {
  const cutoff = new Date(now.getTime() - FIRST_REMINDER_WAIT_DAYS * DAY_MS);

  return {
    status: "OPEN",
    OR: [
      {
        // A reminder went out: the invoice stays overdue until it is paid.
        lastReminderLevel: { gte: 1 },
        OR: [
          { firstReminderSentAt: { not: null } },
          { secondReminderSentAt: { not: null } },
          { thirdReminderSentAt: { not: null } },
          { invoiceSentAt: { not: null } },
        ],
      },
      {
        // No reminder yet: the payment term has run out.
        OR: [{ lastReminderLevel: null }, { lastReminderLevel: 0 }],
        invoiceSentAt: { lte: cutoff },
      },
    ],
  };
}
