// What time does to a proposal: it expires by itself, without a message from the server (PR-06.1). It has
// none of the panel's words, since the number on the tab needs it before the panel is loaded.
import type { Proposal, ProposalState } from "./proposal.ts";

const minute = 60 * 1000;

/** This moment, for the states: a file with runes may not make a `Date` of its own. */
export const currentTime = (): Date => new Date();

export type ExpiringProposal = Pick<Proposal, "state" | "expiresAt">;

/** The state at this moment: an open one is expired from the second on that `expiresAt` names. */
export function proposalStateAt({ state, expiresAt }: ExpiringProposal, now: Date): ProposalState {
  return state === "open" && Date.parse(expiresAt) <= now.getTime() ? "expired" : state;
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
