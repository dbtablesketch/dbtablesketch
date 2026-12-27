// When an event of the audit log happened, in the reader's time zone.
import { describeCheckTime } from "#lib/features/settings/update-check-text.ts";

/** Such as "Dec 27, 2026, 10:00 AM". */
export const describeEventTime = (at: string): string => describeCheckTime(at);

/** To the second and with the time zone, for the tooltip. */
export function describeExactEventTime(at: string, locale = "en"): string {
  const time = new Date(at);
  return Number.isNaN(time.getTime())
    ? at
    : new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "long" }).format(time);
}
