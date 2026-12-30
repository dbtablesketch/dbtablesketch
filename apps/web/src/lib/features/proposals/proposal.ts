// A proposal as the panel shows it (PR-02), and what the panel needs of the state behind it: the design
// preview pretends one, the editor's asks the server.

/** Somebody who sent or decided; null in their place when the account was deleted. */
export type ProposalParticipant = { id: string; name: string };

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
  /** Shows the opened proposal on the diagram (PR-03), until the person closes the review. */
  review(): Promise<void>;
  /** Each of these is about the opened proposal. */
  decline(reason: string | null): Promise<DecisionProblem>;
  reopen(): Promise<DecisionProblem>;
  /** Goes to the list once it is deleted. */
  delete(): Promise<DecisionProblem>;
}
