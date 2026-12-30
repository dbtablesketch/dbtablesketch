// The time that is left of an open proposal, in words.
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

const minute = 60 * 1000;
const day = 24 * 60 * minute;

/** Such as "12 days left", for one that is open. */
export function describeTimeLeft(expiresAt: string, now: Date): string {
  const timeLeft = Date.parse(expiresAt) - now.getTime();
  return timeLeft < day
    ? proposalMessages.lessThanADayLeft
    : proposalMessages.daysLeft(Math.round(timeLeft / day));
}
