// The words of the Proposals panel (PR-02), loaded with it, since only a server has them.
import type { ProposalState } from "#lib/features/proposals/proposal.ts";
import type { ProposalsEnd } from "#lib/features/proposals/proposal-rights.ts";

export const proposalMessages = {
  /** The two tabs of the list. */
  lists: "Open and closed proposals",
  open: "Open",
  closed: "Closed",
  loading: "Loading proposals...",
  loadingProposal: "Loading the proposal...",
  /** Over a list that shows and could not be read again. */
  notUpToDate: "This list may not be up to date.",
  ended: {
    access_ended: "The proposals of this diagram can no longer be reached.",
    other_account: "You are signed in with another account now. Reload to decide here.",
  } satisfies Record<ProposalsEnd, string>,
  noneYet: "No proposals yet.",
  noneYetHint: "Changes that a program proposes through the API or MCP are listed here.",
  noOpen: "No open proposals.",
  noClosed: "No closed proposals.",
  showMore: "Show more",
  tryAgain: "Try again",
  back: "Back",
  gone: "This proposal does not exist anymore.",
  /** Why nothing was decided. The name is that of who was faster. */
  closedMeanwhile: {
    applied: (name: string) => `${name} has already applied this proposal.`,
    declined: (name: string) => `${name} has already declined this proposal.`,
  },
  expiredMeanwhile: "This proposal has expired.",
  notLoadedYet: "The proposal is still loading. Try again in a moment.",
  outOfReach: "The proposals of this diagram can no longer be reached.",
  stillDeciding: "Your last decision is still on its way. Try again in a moment.",
  states: {
    open: "Open",
    applied: "Applied",
    declined: "Declined",
    expired: "Expired",
  } satisfies Record<ProposalState, string>,
  deletedAccount: "Deleted account",
  /** After the name of who sent it: "Raihan, through the API". */
  sentThrough: { api: "through the API", mcp: "through MCP" },
  daysLeft: (dayCount: number) => (dayCount === 1 ? "1 day left" : `${dayCount} days left`),
  lessThanADayLeft: "Less than a day left",
  /** Before the name of who decided. */
  closedBy: { applied: "Applied by", declined: "Declined by" },
  /** Of one that expired. */
  nobodyDecided: "Nobody decided about it in time",
  declineReason: "Reason",
  /** For somebody who may not decide about an open one. */
  whoDecides: "People who can edit this diagram decide about it.",
  decline: "Decline",
  reopen: "Reopen",
  delete: "Delete",
  cancel: "Cancel",
  declineDialog: {
    title: "Decline this proposal?",
    text: "The diagram stays as it is. The proposal can be reopened later.",
    reason: "Reason (optional)",
    characterCount: (count: number, most: number) => `${count} of ${most} characters`,
  },
  deleteDialog: {
    title: "Delete this proposal?",
    text: "It is deleted for everybody, and the diagram stays as it is. This cannot be undone.",
  },
};
