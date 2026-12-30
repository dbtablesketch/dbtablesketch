// What time does to a proposal: it expires by itself, without a message from the server (PR-06.1).
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

import type { Proposal, ProposalState } from "./proposal.ts";

const minute = 60 * 1000;
const day = 24 * 60 * minute;

type ExpiringProposal = Pick<Proposal, "state" | "expiresAt">;

/** The state at this moment: an open one is expired from the second on that `expiresAt` names. */
export function proposalStateAt({ state, expiresAt }: ExpiringProposal, now: Date): ProposalState {
  return state === "open" && Date.parse(expiresAt) <= now.getTime() ? "expired" : state;
}

/** Such as "12 days left", for one that is open. */
export function describeTimeLeft(expiresAt: string, now: Date): string {
  const timeLeft = Date.parse(expiresAt) - now.getTime();
  return timeLeft < day
    ? proposalMessages.lessThanADayLeft
    : proposalMessages.daysLeft(Math.round(timeLeft / day));
}

/** How long the shown times stay right: until the next proposal expires, a minute at most. */
export function millisecondsUntilNextLook(
  proposals: readonly ExpiringProposal[],
  now: Date,
): number {
  const untilExpiries = proposals
    .filter((proposal) => proposalStateAt(proposal, now) === "open")
    .map(({ expiresAt }) => Date.parse(expiresAt) - now.getTime());
  return Math.min(minute, ...untilExpiries);
}
