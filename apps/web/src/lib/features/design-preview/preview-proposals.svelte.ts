// The proposals of the design preview's Proposals tab: made-up ones that can be declined, reopened and
// deleted. Nothing leaves the page and nothing outlives a reload.
import {
  expiryFromNow,
  fakeProposals,
  isOpenNow,
  shibbir,
} from "#lib/features/proposals/fake-proposals.ts";
import type {
  DecisionProblem,
  OpenedProposal,
  Proposal,
  ProposalListName,
  ProposalListView,
  ProposalsPanelState,
} from "#lib/features/proposals/proposal.ts";
import {
  canDecide,
  type ProposalReader,
  type ProposalsEnd,
} from "#lib/features/proposals/proposal-rights.ts";
import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

/** As many as the server gives at a time. */
const proposalsOnPage = 50;

export class PreviewProposals implements ProposalsPanelState {
  readonly reader: ProposalReader;
  readonly isReadingMore = false;
  readonly moreProblem = null;
  /** Why nothing is decided here any more. */
  readonly end: ProposalsEnd | null;
  listName = $state<ProposalListName>("open");
  listProblem = $state<string | null>(null);
  isFocusWanted = $state(false);

  /** Set by the page: shows a proposal on its diagram, and answers why it did not, or null. */
  showReview: (proposal: Proposal) => Promise<string | null> = async () => null;
  /** Set while a review is open: closes it. */
  endReview: () => void = () => {};
  reviewProblem = $state<string | null>(null);
  /** The preview applies in its own page, so there is nothing to ask. */
  readonly applyQuestion = null;
  /** Set by the page. */
  versionAddress: (versionId: string) => string = () => "";

  readonly #areDecisionsRefused: boolean;
  #proposals = $state.raw<Proposal[]>([]);
  #reading = $state<"loading" | "failed" | null>(null);
  #shownCount = $state(proposalsOnPage);
  #openedId = $state<string | null>(null);

  readonly hasNone: boolean = $derived.by(() => this.#proposals.length === 0);
  readonly openCount: number = $derived.by(() => this.#listed("open").length);

  readonly list: ProposalListView = $derived.by(() => {
    if (this.#reading === "loading") {
      return { kind: "loading" };
    }
    if (this.#reading === "failed") {
      return { kind: "failed", problem: discussionMessages.requests.unreachable };
    }
    const listed = this.#listed(this.listName);
    return {
      kind: "ready",
      proposals: listed.slice(0, this.#shownCount),
      hasMore: listed.length > this.#shownCount,
    };
  });

  readonly opened: OpenedProposal | null = $derived.by(() => {
    const id = this.#openedId;
    if (id === null) {
      return null;
    }
    const proposal = this.#proposals.find((candidate) => candidate.id === id);
    return proposal === undefined ? { kind: "gone", id } : { kind: "ready", id, proposal };
  });

  constructor(viewName: string) {
    const fake = fakeProposals(viewName);
    this.reader = { userId: shibbir.id, level: fake.level };
    this.#areDecisionsRefused = fake.areDecisionsRefused ?? false;
    this.end = fake.end ?? null;
    this.listProblem = fake.isListOutdated ? discussionMessages.requests.unreachable : null;
    this.#proposals = fake.proposals;
    this.#reading = fake.reading ?? null;
    this.#openedId = fake.openedId ?? null;
  }

  showListOf(listName: ProposalListName): void {
    this.listName = listName;
    this.#shownCount = proposalsOnPage;
  }

  async showMore(): Promise<void> {
    this.#shownCount += proposalsOnPage;
  }

  readAgain(): void {
    this.#reading = null;
    this.listProblem = null;
  }

  async review(): Promise<void> {
    if (this.opened?.kind === "ready") {
      this.reviewProblem = null;
      this.reviewProblem = await this.showReview(this.opened.proposal);
    }
  }

  /** Whether the opened one may be applied by this person. */
  get isApplyOffered(): boolean {
    return (
      canDecide(this.reader) && this.opened?.kind === "ready" && isOpenNow(this.opened.proposal)
    );
  }

  /** What its review applied. */
  takeApplied(): void {
    this.#change({
      state: "applied",
      closedAt: currentTimeIso(),
      closedBy: shibbir,
      appliedVersionId: undefined,
    });
  }

  open(proposalId: string): void {
    this.reviewProblem = null;
    this.#openedId = proposalId;
  }

  goToList(): void {
    this.#openedId = null;
  }

  async decline(reason: string | null): Promise<DecisionProblem> {
    return this.#change({
      state: "declined",
      closedAt: currentTimeIso(),
      closedBy: shibbir,
      declineReason: reason,
    });
  }

  async reopen(): Promise<DecisionProblem> {
    return this.#change({
      state: "open",
      expiresAt: expiryFromNow(),
      closedAt: null,
      closedBy: null,
      declineReason: null,
      appliedVersionId: null,
    });
  }

  async delete(): Promise<DecisionProblem> {
    if (this.#areDecisionsRefused) {
      return discussionMessages.requests.unreachable;
    }
    this.#proposals = this.#proposals.filter(({ id }) => id !== this.#openedId);
    this.#openedId = null;
    this.endReview();
    return null;
  }

  #listed(listName: ProposalListName): Proposal[] {
    return this.#proposals.filter((proposal) => isOpenNow(proposal) === (listName === "open"));
  }

  #change(changed: Partial<Proposal>): DecisionProblem {
    if (this.#areDecisionsRefused) {
      return discussionMessages.requests.unreachable;
    }
    this.#proposals = this.#proposals.map((proposal) =>
      proposal.id === this.#openedId ? { ...proposal, ...changed } : proposal,
    );
    return null;
  }
}
