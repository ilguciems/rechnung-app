/**
 * A day filter (`from=2026-12-01`) names a calendar day the user sees, while
 * `createdAt` in the database is a timestamp. The bounds are therefore local
 * midnights in Europe/Berlin: an invoice written at 00:30 Berlin time (23:30
 * UTC the day before) counts for the Berlin day. DST is handled by asking the
 * runtime for the offset at the boundary itself.
 */

const BERLIN_TIME_ZONE = "Europe/Berlin";

const pad = (value: number) => String(value).padStart(2, "0");

/** Minutes Europe/Berlin is ahead of UTC at the given instant (60 or 120). */
function berlinOffsetMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BERLIN_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  const wallClockAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );

  return Math.round(
    (wallClockAsUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000,
  );
}

const nextCalendarDay = (date: string): string => {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));

  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
};

/** UTC instant of local midnight in Berlin for a YYYY-MM-DD date. */
export function berlinDayStart(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const midnightUtc = Date.UTC(year, month - 1, day);

  // Two passes settle the offset on a day where DST changes.
  let instant = midnightUtc;

  for (let pass = 0; pass < 2; pass++) {
    instant = midnightUtc - berlinOffsetMinutes(new Date(instant)) * 60_000;
  }

  return new Date(instant);
}

/** Last millisecond of the local day in Berlin. */
export function berlinDayEnd(date: string): Date {
  return new Date(berlinDayStart(nextCalendarDay(date)).getTime() - 1);
}
