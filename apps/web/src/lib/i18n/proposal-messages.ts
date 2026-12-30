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
  /** Told to a screen reader when they come into the list. */
  newProposal: (title: string) => `New proposal: ${title}`,
  newProposals: (count: number) => `${count} new proposals`,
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
  /** Opens the review, in which Apply is. */
  review: "Review changes",
  /** The review of a proposal whose diagram somebody else has changed (PR-03.6). */
  diagramChanged: "The diagram has changed. This is the proposal on the diagram as it is now.",
  undoLabel: (title: string) => `Apply proposal ${title}`,
  /** What the server names the version that it tags before it applies a proposal (VH-07.1). */
  versionBefore: (title: string) => `Before applying: ${title}`,
  /** After the undo of an applied proposal, which stays applied until then (PR-04.4). */
  reopenApplied: "Reopen proposal",
  reopened: (title: string) => `Reopened the proposal ${title}.`,
  notReopened: "The proposal was not reopened.",
  /** Changes of the editor that the server does not have yet, on which it would not find what was seen. */
  changesNotStored: "Your last changes have not reached the server yet. Try again in a moment.",
  /** The question before Apply without a live connection (PR-04.8). */
  applyWithoutLive: {
    title: "Apply this proposal?",
    savedFirst: "Your changes that are not saved yet are saved first.",
    loadedAgain: (versionName: string) =>
      `Live editing is not available, so the diagram is loaded again after it, and Undo cannot take the proposal back. To go back, restore the version "${versionName}" in History.`,
    apply: "Apply",
    saveAndApply: "Save and apply",
  },
  /** Before the reason why nothing was applied after it. */
  changesSaved: "Your changes were saved.",
  appliedNotShown: "The proposal was applied. Reload the page to see the diagram with it.",
  /** The link of an applied proposal (VH-07.3). */
  versionPreview: "Preview the version before it",
  versionDeleted: "The version was deleted.",
  notReadable: "The changes of this proposal could not be loaded.",
  /** Why it does not fit (PR-05.2): "Add column discount: the table orders was deleted." */
  misfit: (operationText: string, reason: string) =>
    `${operationText}: ${reason}${reason.endsWith(".") ? "" : "."}`,
  /** The kind is one of `kinds` below. */
  wasDeleted: (kind: string, name: string) => `the ${kind} ${name} was deleted`,
  kinds: {
    schema: "schema",
    enum: "enum",
    table: "table",
    column: "column",
    index: "index",
    check: "check",
    relationship: "relationship",
    group: "group",
    note: "note",
    object: "object",
  },
  /** What an operation does, by its name; an object is "column discount", or its kind alone. */
  operations: {
    add: (object: string) => `Add ${object}`,
    update: (object: string) => `Change ${object}`,
    delete: (object: string) => `Delete ${object}`,
    move: (object: string) => `Move ${object}`,
    swap: (object: string) => `Swap the ends of ${object}`,
    duplicate: (object: string) => `Copy ${object}`,
    set_members: (object: string) => `Change what is in ${object}`,
    layout: "Change the layout",
    objects: "Change several objects",
  },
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
