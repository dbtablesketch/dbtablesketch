// The words of the Proposals panel (PR-02), loaded with it, since only a server has them.
import type { ProposalState } from "#lib/features/proposals/proposal.ts";

export const proposalMessages = {
  /** The two tabs of the list. */
  lists: "Open and closed proposals",
  open: "Open",
  closed: "Closed",
  loading: "Loading proposals...",
  loadingProposal: "Loading the proposal...",
  noneYet: "No proposals yet.",
  noneYetHint: "Changes that a program proposes through the API or MCP are listed here.",
  noOpen: "No open proposals.",
  noClosed: "No closed proposals.",
  showMore: "Show more",
  tryAgain: "Try again",
  back: "Back",
  gone: "This proposal does not exist anymore.",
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
