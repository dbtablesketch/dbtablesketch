// The state of the Proposals panel (PR-02.1): the open or the closed proposals and the opened one, read
// from the server through the requests it is given. What a person decides is sent once: when its answer
// is lost, the proposal is read again and shows what is true, also when somebody else was faster
// (PR-04.7).
import { ReviewOutdatedError } from "#lib/features/change-review/review-outdated-error.ts";
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";
import {
  ProposalClosedError,
  type ProposalClosing,
  type ProposalListPage,
  type ProposalPatch,
  type ProposalRequests,
} from "#lib/server-api/proposals-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  isAnswerLost,
  isReviewOutdated,
  ProposalApplier,
  whenCome,
  type Applied,
  type ApplyingEditor,
} from "./apply-proposal.ts";
import { OpenProposalCount } from "./open-proposal-count.svelte.ts";
import type {
  ApplyQuestion,
  DecisionProblem,
  OpenedProposal,
  Proposal,
  ProposalListName,
  ProposalListView,
  ProposalsPanelState,
} from "./proposal.ts";
import { isProposalId } from "./proposal-address.ts";
import { currentTime, proposalStateAt } from "./proposal-expiry.ts";
import type { ProposalToReview } from "./proposal-review.ts";

export type ProposalsPorts = {
  requests: ProposalRequests;
  /** Who decides here. */
  userId: string;
  /**
   * Whether the diagram is within the person's reach. Afterwards nothing is asked any more, and what
   * was being read is dropped.
   */
  canRead: () => boolean;
  /** What is said about an answer that is none of the API's. */
  unexpectedAnswer: string;
  /** The number on the tab, when it is there before the panel. */
  openCount?: OpenProposalCount;
  /** Whether this person may apply, decline and reopen now. */
  canDecide: () => boolean;
  /** Shows a proposal on the diagram until it is applied or closed; answers why it was not, or null. */
  showReview: (proposalToReview: ProposalToReview) => Promise<string | null>;
  applyingEditor: ApplyingEditor;
  /** The address of a version's preview. */
  versionAddress: (versionId: string) => string;
  /** Says something that is about no place in the panel. */
  tell: (text: string) => void;
};

type ReadProposals = { proposals: Proposal[]; nextAfter: string | null };

export class ProposalsState implements ProposalsPanelState {
  listName = $state<ProposalListName>("open");
  hasNone = $state(false);
  isReadingMore = $state(false);
  moreProblem = $state<string | null>(null);
  opened = $state.raw<OpenedProposal | null>(null);
  isFocusWanted = $state(false);
  /** The proposal whose review is open, null while there is none. */
  reviewedId = $state<string | null>(null);
  applyQuestion = $state.raw<ApplyQuestion | null>(null);
  #reviewFailure = $state.raw<{ id: string; problem: string } | null>(null);
  readonly reviewProblem: string | null = $derived.by(() =>
    this.#reviewFailure !== null && this.#reviewFailure.id === this.opened?.id
      ? this.#reviewFailure.problem
      : null,
  );
  readonly openCount: OpenProposalCount;

  #read = $state.raw<ReadProposals | null>(null);
  #readingProblem = $state<string | null>(null);

  readonly listProblem: string | null = $derived.by(() =>
    this.#read === null ? null : this.#readingProblem,
  );

  readonly list: ProposalListView = $derived.by(() => {
    if (this.#read !== null) {
      const { proposals, nextAfter } = this.#read;
      return { kind: "ready", proposals, hasMore: nextAfter !== null };
    }
    return this.#readingProblem === null
      ? { kind: "loading" }
      : { kind: "failed", problem: this.#readingProblem };
  });

  readonly #ports: ProposalsPorts;
  readonly #applier: ProposalApplier;
  /** Count what was asked for, since only the answer to the last one counts. */
  #listNumber = 0;
  #openedNumber = 0;
  /** The reading of the list from its start, null while there is none. */
  #listReading: Promise<void> | null = null;
  /** Whether the list is to be read once more after what is on its way. */
  #isListWanted = false;
  /** The last reading of the opened proposal. */
  #openedReading: Promise<void> = Promise.resolve();
  #isDeciding = false;
  /** The changes of the proposal that was read last; the server never changes them. */
  #lastPatch: { id: string; patch: ProposalPatch } | null = null;
  /** Whether the person agreed that the diagram is saved, and loaded again after it (PR-04.8). */
  #isLoadingAgainAgreed = false;
  /** The review that is open or about to be; its end closes it. */
  #review: { id: string; ending: AbortController } | null = null;

  constructor(ports: ProposalsPorts) {
    this.#ports = ports;
    this.openCount = ports.openCount ?? new OpenProposalCount();
    this.#applier = new ProposalApplier({
      applyProposal: (proposalId, application) =>
        ports.requests.applyProposal(proposalId, application),
      userId: ports.userId,
      editor: ports.applyingEditor,
      reopen: (proposal) => void this.#reopenAfterUndo(proposal),
    });
  }

  versionAddress(versionId: string): string {
    return this.#ports.versionAddress(versionId);
  }

  /**
   * Reads what shows again, as far as it was loaded. Asked for while the list is on its way, it is read
   * once more after that, so that many changes in a row never keep an answer from being shown.
   */
  async load(): Promise<void> {
    await Promise.all([this.#readListAgain(), this.#readOpened()]);
  }

  /** Reads the list alone again, as `load` does. */
  loadList(): Promise<void> {
    return this.#readListAgain();
  }

  showListOf(listName: ProposalListName): void {
    if (listName !== this.listName) {
      this.listName = listName;
      this.#read = null;
      this.#readingProblem = null;
      void this.#readList();
    }
  }

  async showMore(): Promise<void> {
    if (this.isReadingMore || !this.#ports.canRead()) {
      return;
    }
    this.isReadingMore = true;
    this.moreProblem = null;
    // The list may be on its way from its start, and be asked for anew meanwhile.
    while (this.#listReading !== null) {
      await this.#listReading;
    }
    const listNumber = this.#listNumber;
    const read = this.#read;
    try {
      if (read === null || read.nextAfter === null || !this.#ports.canRead()) {
        return;
      }
      const page = await this.#ports.requests.listProposals(this.listName, read.nextAfter);
      if (this.#isListCurrent(listNumber)) {
        // What was decided meanwhile is in `#read`, not in `read`.
        this.#show([...(this.#read?.proposals ?? []), ...page.proposals], page);
      }
    } catch (error) {
      if (this.#isListCurrent(listNumber)) {
        this.moreProblem = this.#problemOf(error);
      }
    } finally {
      this.isReadingMore = false;
      if (this.#isListWanted) {
        void this.#readList();
      }
    }
  }

  readAgain(): void {
    if (this.opened === null) {
      this.#readingProblem = null;
      void this.#readList();
    } else {
      this.open(this.opened.id);
    }
  }

  open(proposalId: string): void {
    this.endReview();
    this.#reviewFailure = null;
    const listed = this.#read?.proposals.find(({ id }) => id === proposalId);
    this.opened =
      listed === undefined
        ? { kind: "loading", id: proposalId }
        : { kind: "ready", id: proposalId, proposal: listed };
    void this.#readOpened();
  }

  /**
   * Opens what a link asks for with its review (PR-02.3). An address can hold anything, and only an id
   * goes into a request.
   */
  openAsked(askedText: string): void {
    this.isFocusWanted = true;
    if (isProposalId(askedText)) {
      this.open(askedText);
      void this.review();
    } else {
      this.endReview();
      this.#openedNumber += 1;
      this.opened = { kind: "gone", id: askedText };
    }
  }

  async review(): Promise<void> {
    const id = this.opened?.id;
    if (id === undefined || this.#review !== null) {
      return;
    }
    const review = { id, ending: new AbortController() };
    this.#review = review;
    this.#reviewFailure = null;
    try {
      const patch = await this.#patchOf(id);
      const { opened } = this;
      if (review.ending.signal.aborted || opened?.kind !== "ready") {
        return;
      }
      if (patch === null) {
        const problem = this.#ports.canRead()
          ? proposalMessages.notReadable
          : proposalMessages.outOfReach;
        this.#reviewFailure = { id, problem };
        return;
      }
      this.reviewedId = id;
      const problem = await this.#ports.showReview({
        proposal: opened.proposal,
        patch,
        isApplyOffered: () => this.#isApplyOffered(id),
        askBeforeApplying: () => this.#askBeforeApplying(),
        apply: (digest) => this.#apply(digest),
        signal: review.ending.signal,
      });
      this.#reviewFailure = problem === null ? null : { id, problem };
    } finally {
      if (this.#review === review) {
        this.applyQuestion?.answer(false);
        this.#review = null;
        this.reviewedId = null;
      }
    }
  }

  /** Closes the review, such as when its proposal is gone. */
  endReview(): void {
    this.applyQuestion?.answer(false);
    const review = this.#review;
    this.#review = null;
    this.reviewedId = null;
    review?.ending.abort();
  }

  /** The changes of the opened proposal, null when they could not be read. */
  async #patchOf(proposalId: string): Promise<ProposalPatch | null> {
    const readPatch = () => (this.#lastPatch?.id === proposalId ? this.#lastPatch.patch : null);
    if (readPatch() === null || this.opened?.kind === "loading") {
      // A live message can have it read once more meanwhile, and only the last answer counts.
      let reading: Promise<void> | null = null;
      while (reading !== this.#openedReading) {
        reading = this.#openedReading;
        await reading;
      }
    }
    if (readPatch() === null && this.opened?.id === proposalId) {
      // That reading failed, or was for another one.
      await this.#readOpened();
    }
    return readPatch();
  }

  #isApplyOffered(proposalId: string): boolean {
    const { opened } = this;
    return (
      this.#ports.canDecide() &&
      opened?.kind === "ready" &&
      opened.id === proposalId &&
      isOpen(opened.proposal)
    );
  }

  /**
   * Without a live connection the diagram is saved first and loaded again after it, which ends its undo
   * steps, so the person is asked (PR-04.8).
   */
  #askBeforeApplying(): Promise<boolean> {
    const { applyingEditor: editor } = this.#ports;
    const { opened } = this;
    this.#isLoadingAgainAgreed = false;
    if (editor.isLive() || opened?.kind !== "ready") {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      this.applyQuestion = {
        title: opened.proposal.title,
        hasUnsavedChanges: editor.hasUnsavedChanges(),
        answer: (isYes) => {
          this.applyQuestion = null;
          this.#isLoadingAgainAgreed = isYes;
          resolve(isYes);
        },
      };
    });
  }

  /**
   * Applies the opened proposal as its review showed it; throws with the reason when it did not, and
   * says when the changes made here were saved for it all the same.
   */
  async #apply(digest: string): Promise<void> {
    if (!(await this.#storeChanges())) {
      await this.#applyStored(digest);
      return;
    }
    try {
      await this.#applyStored(digest);
    } catch (error) {
      if (error instanceof ReviewOutdatedError) {
        // The review says in its own words that the diagram is another one.
        this.#ports.tell(proposalMessages.changesSaved);
        throw error;
      }
      const problem = error instanceof Error ? error.message : String(error);
      throw new Error(`${proposalMessages.changesSaved} ${problem}`, { cause: error });
    }
  }

  /**
   * The server gets the changes made here, since the digest is of the diagram with them. Answers whether
   * they were saved just for this, and throws when the server does not have them.
   */
  async #storeChanges(): Promise<boolean> {
    const { applyingEditor: editor } = this.#ports;
    if (editor.isLive() || !this.#isLoadingAgainAgreed) {
      if (!(await editor.whenStored())) {
        throw new Error(proposalMessages.changesNotStored);
      }
      return false;
    }
    const hadUnsavedChanges = editor.hasUnsavedChanges();
    const problem = await editor.save();
    if (problem !== null) {
      throw new Error(problem);
    }
    return hadUnsavedChanges;
  }

  async #applyStored(digest: string): Promise<void> {
    const proposalId = this.#review?.id ?? null;
    if (this.opened?.id !== proposalId) {
      throw new Error(proposalMessages.notLoadedYet);
    }
    const outcome = { applied: null as Applied | null, isOutdated: false };
    const problem = await this.#decide(async (proposal) => {
      try {
        outcome.applied = await this.#applier.apply(proposal, digest);
      } catch (error) {
        outcome.isOutdated = isReviewOutdated(error);
        throw error;
      }
      // Its answer is not the proposal, which now says who applied it.
      void this.#readOpened();
    }, isAppliedBy(this.#ports.userId));
    if (problem !== null) {
      throw outcome.isOutdated ? new ReviewOutdatedError(problem) : new Error(problem);
    }
    // After a lost answer the proposal was read, and was applied after all.
    const applied =
      outcome.applied ??
      (proposalId === null ? null : this.#applier.takeAppliedAfterAll(proposalId));
    // The review closes on a diagram that has the changes.
    if (applied === null || (await whenCome(applied))) {
      return;
    }
    const { applyingEditor: editor } = this.#ports;
    if (!editor.isLive() && !(await editor.loadAgain())) {
      this.#ports.tell(proposalMessages.appliedNotShown);
    }
  }

  /** The undo of an applied proposal offers this (PR-04.4). Another one may be open by then. */
  async #reopenAfterUndo(proposal: Proposal): Promise<void> {
    const problem = await this.#decideAbout(
      { ...proposal, state: "applied" },
      ({ id }) => this.#sendReopen(id),
      isOpen,
    );
    this.#ports.tell(
      problem === null
        ? proposalMessages.reopened(proposal.title)
        : `${proposalMessages.notReopened} ${problem}`,
    );
  }

  async #sendReopen(proposalId: string): Promise<void> {
    this.#take(await this.#ports.requests.reopenProposal(proposalId));
  }

  goToList(): void {
    this.endReview();
    this.#openedNumber += 1;
    this.opened = null;
  }

  decline(reason: string | null): Promise<DecisionProblem> {
    return this.#decide(async ({ id }) => {
      this.#take(await this.#ports.requests.declineProposal(id, reason));
    }, isDeclinedBy(this.#ports.userId));
  }

  reopen(): Promise<DecisionProblem> {
    return this.#decide(({ id }) => this.#sendReopen(id), isOpen);
  }

  delete(): Promise<DecisionProblem> {
    return this.#decide(
      async ({ id }) => {
        try {
          await this.#ports.requests.deleteProposal(id);
        } catch (error) {
          // Somebody else has deleted it, which is what was wanted.
          if (!isGone(error)) {
            throw error;
          }
        }
        this.#leave(id);
      },
      () => false,
      (id) => this.#leave(id),
    );
  }

  /**
   * Sends one decision about the opened proposal, and answers why it was not made. `isAsWanted` says of a
   * proposal that was read after a lost answer whether the decision was made after all; `onGone` is for
   * one that is not there then.
   */
  async #decide(
    send: (proposal: Proposal) => Promise<void>,
    isAsWanted: (proposal: Proposal) => boolean,
    onGone: ((proposalId: string) => void) | null = null,
  ): Promise<DecisionProblem> {
    const { opened } = this;
    if (opened?.kind !== "ready") {
      return opened?.kind === "gone" ? proposalMessages.gone : proposalMessages.notLoadedYet;
    }
    return this.#decideAbout(opened.proposal, send, isAsWanted, onGone);
  }

  async #decideAbout(
    proposal: Proposal,
    send: (proposal: Proposal) => Promise<void>,
    isAsWanted: (proposal: Proposal) => boolean,
    onGone: ((proposalId: string) => void) | null = null,
  ): Promise<DecisionProblem> {
    if (!this.#ports.canRead()) {
      return proposalMessages.outOfReach;
    }
    if (this.#isDeciding) {
      return proposalMessages.stillDeciding;
    }
    this.#isDeciding = true;
    try {
      await send(proposal);
      return null;
    } catch (error) {
      return await this.#afterFailure(proposal, error, isAsWanted, onGone);
    } finally {
      this.#isDeciding = false;
      // A list that was asked for before the decision does not have it.
      void this.#readList();
    }
  }

  async #afterFailure(
    proposal: Proposal,
    error: unknown,
    isAsWanted: (proposal: Proposal) => boolean,
    onGone: ((proposalId: string) => void) | null,
  ): Promise<DecisionProblem> {
    if (!this.#ports.canRead()) {
      return proposalMessages.outOfReach;
    }
    if (isGone(error)) {
      this.#takeGone(proposal.id);
      return proposalMessages.gone;
    }
    if (error instanceof ProposalClosedError) {
      this.#take({
        ...proposal,
        ...error.closing,
        declineReason: null,
        appliedVersionId: undefined,
      });
      // The refusal does not say why somebody declined it, or which version is from before it.
      void this.#readOpened();
      return wordsOfClosing(error.closing);
    }
    if (!isAnswerLost(error)) {
      return this.#problemOf(error);
    }
    try {
      const { proposal: found } = await this.#ports.requests.readProposal(proposal.id);
      if (!this.#ports.canRead()) {
        return proposalMessages.outOfReach;
      }
      this.#take(found);
      if (isAsWanted(found)) {
        return null;
      }
      const state = proposalStateAt(found, currentTime());
      // Only what is new to the person says more than the failure itself.
      return state === "open" || state === proposal.state
        ? this.#problemOf(error)
        : wordsOfClosing({ ...found, state });
    } catch (readError) {
      if (isGone(readError) && this.#ports.canRead()) {
        if (onGone !== null) {
          onGone(proposal.id);
          return null;
        }
        this.#takeGone(proposal.id);
        return proposalMessages.gone;
      }
      return this.#problemOf(error);
    }
  }

  /** Reads the opened proposal, which keeps showing meanwhile. */
  #readOpened(): Promise<void> {
    this.#openedReading = this.#readOpenedNow();
    return this.#openedReading;
  }

  async #readOpenedNow(): Promise<void> {
    const { opened } = this;
    // One that is gone does not come back.
    if (opened === null || opened.kind === "gone" || !this.#ports.canRead()) {
      return;
    }
    const { id } = opened;
    this.#openedNumber += 1;
    const openedNumber = this.#openedNumber;
    const isCurrent = () => openedNumber === this.#openedNumber && this.#ports.canRead();
    try {
      const { proposal, patch } = await this.#ports.requests.readProposal(id);
      if (this.opened?.id === id) {
        this.#lastPatch = { id, patch };
      }
      if (isCurrent()) {
        this.#take(proposal);
      }
    } catch (error) {
      if (!isCurrent()) {
        return;
      }
      if (isGone(error)) {
        this.#takeGone(id);
      } else if (this.opened?.kind !== "ready") {
        this.opened = { kind: "failed", id, problem: this.#problemOf(error) };
      }
    }
  }

  async #readListAgain(): Promise<void> {
    if (this.#listReading === null && !this.isReadingMore) {
      await this.#readList();
    } else {
      this.#isListWanted = true;
      await this.#listReading;
    }
  }

  /** Reads the list from its start; an answer that is on its way does not count any more. */
  #readList(): Promise<void> {
    this.#isListWanted = false;
    if (!this.#ports.canRead()) {
      return Promise.resolve();
    }
    this.#listNumber += 1;
    const listNumber = this.#listNumber;
    const reading = this.#readListFromStart(listNumber).finally(async () => {
      if (listNumber !== this.#listNumber) {
        return;
      }
      this.#listReading = null;
      if (this.#isListWanted) {
        await this.#readList();
      }
    });
    this.#listReading = reading;
    return reading;
  }

  async #readListFromStart(listNumber: number): Promise<void> {
    const { requests } = this.#ports;
    const { listName } = this;
    const leastCount = this.#read?.proposals.length ?? 0;
    this.moreProblem = null;
    try {
      // Page after page until there are as many as before or no more, then all of them show at once.
      let page = await requests.listProposals(listName, null);
      const proposals = [...page.proposals];
      while (
        this.#isListCurrent(listNumber) &&
        page.nextAfter !== null &&
        proposals.length < leastCount
      ) {
        page = await requests.listProposals(listName, page.nextAfter);
        proposals.push(...page.proposals);
      }
      const hasNone =
        this.#isListCurrent(listNumber) &&
        proposals.length === 0 &&
        page.openCount === 0 &&
        (listName === "closed" || (await this.#hasNoClosed()));
      if (this.#isListCurrent(listNumber)) {
        this.hasNone = hasNone;
        this.#show(proposals, page);
      }
    } catch (error) {
      // What was read before stays: a decision about it is judged by the server.
      if (this.#isListCurrent(listNumber)) {
        this.#readingProblem = this.#problemOf(error);
      }
    }
  }

  /** Whether the closed list is empty too; no when nobody can tell. */
  async #hasNoClosed(): Promise<boolean> {
    try {
      const { proposals } = await this.#ports.requests.listProposals("closed", null);
      return proposals.length === 0;
    } catch {
      return false;
    }
  }

  #isListCurrent(listNumber: number): boolean {
    return listNumber === this.#listNumber && this.#ports.canRead();
  }

  #show(proposals: Proposal[], { nextAfter, openCount }: ProposalListPage): void {
    this.#read = { proposals, nextAfter };
    this.#readingProblem = null;
    if (this.listName === "open") {
      this.openCount.takeOpen(openCount, proposals);
    } else {
      this.openCount.takeCount(openCount);
    }
  }

  /** A proposal as it is now: its row, its head and the number follow. */
  #take(proposal: Proposal): void {
    this.openCount.takeChange(proposal);
    this.#changeRows((rows) => rows.map((row) => (row.id === proposal.id ? proposal : row)));
    if (this.opened?.id === proposal.id) {
      // What was asked for before is older than this.
      this.#openedNumber += 1;
      this.opened = { kind: "ready", id: proposal.id, proposal };
    }
  }

  #takeGone(proposalId: string): void {
    if (this.#review?.id === proposalId) {
      this.endReview();
    }
    this.#changeRows((rows) => rows.filter(({ id }) => id !== proposalId));
    if (this.opened?.id === proposalId) {
      this.#openedNumber += 1;
      this.opened = { kind: "gone", id: proposalId };
    }
  }

  /** After a deletion: to the list, unless another proposal was opened meanwhile. */
  #leave(proposalId: string): void {
    this.#takeGone(proposalId);
    if (this.opened?.id === proposalId) {
      this.goToList();
    }
  }

  #changeRows(change: (rows: Proposal[]) => Proposal[]): void {
    if (this.#read !== null) {
      this.#read = { ...this.#read, proposals: change(this.#read.proposals) };
    }
  }

  #problemOf(error: unknown): string {
    return problemMessageOf(error, this.#ports.unexpectedAnswer);
  }
}

const isOpen = (proposal: Proposal): boolean => proposalStateAt(proposal, currentTime()) === "open";

const isDeclinedBy =
  (userId: string) =>
  ({ state, closedBy }: Proposal): boolean =>
    state === "declined" && closedBy?.id === userId;

const isAppliedBy =
  (userId: string) =>
  ({ state, closedBy }: Proposal): boolean =>
    state === "applied" && closedBy?.id === userId;

const isGone = (error: unknown): boolean =>
  error instanceof AuthRequestError && error.status === 404;

const wordsOfClosing = ({
  state,
  closedBy,
}: Pick<ProposalClosing, "state" | "closedBy">): string =>
  state === "expired"
    ? proposalMessages.expiredMeanwhile
    : proposalMessages.closedMeanwhile[state](closedBy?.name ?? proposalMessages.deletedAccount);
