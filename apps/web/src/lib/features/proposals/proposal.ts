// A proposal as the panel shows it (PR-02), and what the panel needs of the state behind it: the design
// preview pretends one, the editor's asks the server.

/** Somebody who sent or decided; null in their place when the account was deleted. */
export type ProposalParticipant = {
  id: string;
  name: string;
  /** Where the photo is; none leaves the initials (AC-07.6). */
  photoAddress?: string | null;
};

export type ProposalState = "open" | "applied" | "declined" | "expired";

export type Proposal = {
  id: string;
  /** Written by a program, as every text of it: shown as the characters sent and nothing else. */
  title: string;
  message: string | null;
  /** As it was when it was read. `proposalStateAt` knows whether it has expired since. */
  state: ProposalState;
  /** Whose token sent it. */
  sentBy: ProposalParticipant | null;
  sentThrough: "api" | "mcp";
  /** RFC 3339 text, as every time here. */
  createdAt: string;
  expiresAt: string;
  /** Null while nobody has decided, also for one that expired. */
  closedAt: string | null;
  closedBy: ProposalParticipant | null;
  /** Null without a reason, and for one that is not declined. */
  declineReason: string | null;
  /**
   * The version from just before it was applied (VH-07); null for one that is not applied and once that
   * version was deleted, undefined while nobody has asked.
   */
  appliedVersionId: string | null | undefined;
};

/** The most characters of a decline reason, in code points as the server counts them (PR-04.5). */
export const longestDeclineReason = 500;

export type ProposalListName = "open" | "closed";

export type ProposalListView =
  | { kind: "loading" }
  | { kind: "failed"; problem: string }
  | { kind: "ready"; proposals: readonly Proposal[]; hasMore: boolean };

export type OpenedProposal =
  | { kind: "loading"; id: string }
  | { kind: "failed"; id: string; problem: string }
  /** It was deleted, or never was there. */
  | { kind: "gone"; id: string }
  | { kind: "ready"; id: string; proposal: Proposal };

/** What a decision answers: why it was not made, in words, or null once it is. */
export type DecisionProblem = string | null;

/** What is asked before it is done. */
export type ProposalQuestion = "decline" | "delete";

/** Asked before a proposal is applied without a live connection (PR-04.8). */
export type ApplyQuestion = {
  title: string;
  /** Whether there are changes that the server does not have, which are saved first. */
  hasUnsavedChanges: boolean;
  answer: (isYes: boolean) => void;
};

export interface ProposalsPanelState {
  readonly listName: ProposalListName;
  /** The chosen list, the newest first. */
  readonly list: ProposalListView;
  /** Why the list that shows could not be read again, null while it is as new as it can be. */
  readonly listProblem: string | null;
  /** Whether the diagram has no proposal at all, open or closed. */
  readonly hasNone: boolean;
  readonly isReadingMore: boolean;
  readonly moreProblem: string | null;
  /** The proposal in place of the list, null while the list shows. */
  readonly opened: OpenedProposal | null;
  /** Whether what shows was asked for from outside of the panel, which then takes the focus. */
  isFocusWanted: boolean;
  showListOf(listName: ProposalListName): void;
  showMore(): Promise<void>;
  /** Reads again what failed: the opened proposal, or the list. */
  readAgain(): void;
  open(proposalId: string): void;
  goToList(): void;
  /** Why the opened proposal could not be shown on the diagram, null while nothing is wrong. */
  readonly reviewProblem: string | null;
  /** What the person is asked before the reviewed proposal is applied, null while nothing is. */
  readonly applyQuestion: ApplyQuestion | null;
  /** The address of a version's preview (VH-07.3). */
  versionAddress(versionId: string): string;
  /** Shows the opened proposal on the diagram (PR-03), until the person closes the review. */
  review(): Promise<void>;
  /** Each of these is about the opened proposal. */
  decline(reason: string | null): Promise<DecisionProblem>;
  reopen(): Promise<DecisionProblem>;
  /** Goes to the list once it is deleted. */
  delete(): Promise<DecisionProblem>;
}
