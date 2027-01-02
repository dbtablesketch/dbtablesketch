// When a message was written, for the panel: how long ago in words, and the exact time in a tooltip.
import { describeSavedTime } from "#lib/features/diagrams/saved-time.ts";

/** Such as "5 minutes ago", or "Nov 3, 2026" after a week; "now" too for a clock that is ahead. */
export const describeMessageTime = (at: string, now: Date, locale = "en"): string =>
  describeSavedTime(at, now, locale);

/** Such as "Monday, December 28, 2026 at 2:05 PM", in the reader's time zone. */
export function describeExactMessageTime(at: string, locale = "en"): string {
  const time = new Date(at);
  return Number.isNaN(time.getTime())
    ? at
    : new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short" }).format(time);
}
