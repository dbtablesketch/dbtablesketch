// Applying a proposal from its review (PR-04.3, PR-04.4): the server applies what it stored, and the
// change comes in over the live connection as one undo step of this tab. The two can come in any order,
// and the answer can be lost, so the tab names the change before it asks for it.
import { newObjectId } from "#lib/core";
import type { StepNote } from "#lib/features/diagrams/step-notes.ts";
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";
import {
  ProposalClosedError,
  ProposalDoesNotFitError,
  type ProposalRequests,
} from "#lib/server-api/proposals-client.ts";
import { AuthRequestError, unexpectedAnswerCode } from "#lib/server-api/server-api-request.ts";

import type { Proposal } from "./proposal.ts";

/** What applying needs of the editor. */
export type ApplyingEditor = {
  /** Whether changes go to the server as they are made, and its changes come in here (RT-07.7). */
  isLive: () => boolean;
  /** Without a live connection: whether the server does not have every change made here. */
  hasUnsavedChanges: () => boolean;
  /** Without a live connection: saves them, and answers why they are not saved, or null. */
  save: () => Promise<string | null>;
  /** Loads the diagram as the server has it. False when it does not show here then. */
  loadAgain: () => Promise<boolean>;
  /** Live: resolves once the server has every change made here so far; false when it cannot have them now. */
  whenStored: () => Promise<boolean>;
  /**
   * Makes the change with this id an own undo step with the label once it comes, which `onCome` is told.
   * False when nothing brings it.
   */
  expectOwn: (
    batchId: string,
    label: string,
    onCome: (undoStep: number) => void,
  ) => Promise<boolean>;
  /** The server did not make that change after all. */
  expectNoLonger: (batchId: string) => Promise<void>;
  /** The step is there: what the messages about its undo say (PR-04.4), and its name for a screen reader. */
  noteStep: (undoStep: number, label: string, note: StepNote) => void;
};

export type ProposalApplierPorts = {
  applyProposal: ProposalRequests["applyProposal"];
  /** Who applies here. */
  userId: string;
  editor: ApplyingEditor;
  /** Opens an applied proposal again after its undo, and says when that did not work. */
  reopen: (proposal: Proposal) => void;
};

/** How long an applied change may take to come before the review closes without it. */
export const longestWaitForChange = 5_000;

/** One change that the server was asked for, until it is known that it made none. */
type Attempt = {
  proposalId: string;
  /** Only opening it again changes when a proposal expires, so this tells whether that happened since. */
  expiresAt: string;
  batchId: string;
  /** Whether it came in; false at once when nothing brings it. */
  hasCome: Promise<boolean>;
};

/** What the server applied. */
export type Applied = Pick<Attempt, "hasCome">;

export class ProposalApplier {
  readonly #ports: ProposalApplierPorts;
  /**
   * The last one whose answer was lost. Sent again with the same id, the change is made once. After the
   * proposal was opened again it does not count: that one may be stored, and its id is taken then.
   */
  #unanswered: Attempt | null = null;

  constructor(ports: ProposalApplierPorts) {
    this.#ports = ports;
  }

  /**
   * Has the server apply the proposal with the digest of what the person saw. Throws what the request
   * throws. Resolves once it is applied, with what waits until the change is in the diagram here.
   */
  async apply(proposal: Proposal, digest: string): Promise<Applied> {
    const { applyProposal, editor } = this.#ports;
    const unanswered = this.#unanswered;
    const isSameProposal =
      unanswered?.proposalId === proposal.id && unanswered.expiresAt === proposal.expiresAt;
    const earlier = isSameProposal ? unanswered : null;
    const attempt = earlier ?? (await this.#expect(proposal));
    this.#unanswered = attempt;
    try {
      await applyProposal(proposal.id, { batchId: attempt.batchId, digest });
    } catch (error) {
      if (isAnswerLost(error)) {
        throw error;
      }
      this.#unanswered = null;
      if (earlier === null || !this.#isAppliedHere(error)) {
        await editor.expectNoLonger(attempt.batchId);
        throw error;
      }
      // The first try had worked.
    }
    this.#unanswered = null;
    return attempt;
  }

  /** A proposal that was read after a lost answer turned out to be applied from here. */
  takeAppliedAfterAll(proposalId: string): Applied | null {
    const attempt = this.#unanswered?.proposalId === proposalId ? this.#unanswered : null;
    if (attempt !== null) {
      this.#unanswered = null;
    }
    return attempt;
  }

  async #expect(proposal: Proposal): Promise<Attempt> {
    const { editor, reopen } = this.#ports;
    const batchId = newObjectId();
    const label = proposalMessages.undoLabel(proposal.title);
    let tellCome = () => {};
    const coming = new Promise<boolean>((resolve) => (tellCome = () => resolve(true)));
    const isExpected = await editor.expectOwn(batchId, label, (undoStep) => {
      editor.noteStep(undoStep, label, {
        versionBefore: proposalMessages.versionBefore(proposal.title),
        offerAfterUndo: { label: proposalMessages.reopenApplied, run: () => reopen(proposal) },
      });
      tellCome();
    });
    return {
      proposalId: proposal.id,
      expiresAt: proposal.expiresAt,
      batchId,
      hasCome: isExpected ? coming : Promise.resolve(false),
    };
  }

  #isAppliedHere(error: unknown): boolean {
    return (
      error instanceof ProposalClosedError &&
      error.closing.state === "applied" &&
      error.closing.closedBy?.id === this.#ports.userId
    );
  }
}

/**
 * Waits until the change is in the diagram, but not for ever: a connection can be lost just then.
 * Answers whether it is.
 */
export async function whenCome({ hasCome }: Applied): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const isLongEnough = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), longestWaitForChange);
  });
  const isHere = await Promise.race([hasCome, isLongEnough]);
  clearTimeout(timer);
  return isHere;
}

/** Whether the server may have stored a decision although it seems to have failed. */
export const isAnswerLost = (error: unknown): boolean =>
  error instanceof AuthRequestError &&
  (error.status === 0 || error.status >= 500 || error.code === unexpectedAnswerCode);

/** Whether the server refused since its diagram is another one than the one that was reviewed (PR-05.4). */
export const isReviewOutdated = (error: unknown): boolean =>
  error instanceof ProposalDoesNotFitError ||
  (error instanceof AuthRequestError &&
    (error.code === "review_outdated" || error.code === "no_changes"));
