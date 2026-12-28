// The changes that a page before this one could not bring to the server (RT-04.5, RT-04.8): the recovery
// draft has them as they were to be sent. The server says first which of them it has: joining from the
// revision under the oldest one gives every batch since, with its id. What is left is sent under its own
// id when the person says so, or by itself after an update of the server. The core knows nothing of
// them: once the server took one it comes in as any other batch.
import type {
  Id,
  LiveNotApplied,
  LiveRefusedMessage,
  LiveWaitingChange,
} from "@dbtablesketch/core-protocol";

import type { KeptChanges } from "#lib/storage/recovery-drafts.ts";

/** Under which id the changes of one account in one diagram are kept. */
export function keptDraftId(diagramId: string, userId: string): string {
  return `${keptDraftsStart(diagramId)}${userId}`;
}

/** How the ids of all accounts' changes in the diagram begin. */
export function keptDraftsStart(diagramId: string): string {
  return `${diagramId}/`;
}

export class WaitingKeptChanges {
  readonly userId: string | null;
  /** Those the server has not answered, oldest first. */
  #changes: LiveWaitingChange[];
  /** Whether the person wants them in the diagram. */
  isWanted: boolean;
  /** Whether the server has said which of them it has. */
  isChecked = false;
  /** The revision up to which the server tells what it has; null before it was asked. */
  #checkedAtRevision: number | null = null;

  constructor({ userId, changes, isSentByItself }: KeptChanges) {
    this.userId = userId;
    this.#changes = [...changes];
    this.isWanted = isSentByItself;
  }

  get changes(): readonly LiveWaitingChange[] {
    return this.#changes;
  }

  /** The revision to join from: that of the document, or the one under the oldest change. */
  joinRevision(documentRevision: number): number {
    return this.isChecked
      ? documentRevision
      : Math.min(documentRevision, ...this.#changes.map(({ message }) => message.base_revision));
  }

  /** The editor joined from `joinRevision`, and the batches up to `serverRevision` follow. */
  joined(documentRevision: number, serverRevision: number): void {
    if (this.isChecked) {
      return;
    }
    this.#checkedAtRevision = serverRevision;
    this.received(this.joinRevision(documentRevision));
  }

  /** Every batch up to this revision came. */
  received(revision: number): void {
    if (this.#checkedAtRevision !== null && revision >= this.#checkedAtRevision) {
      this.isChecked = true;
    }
  }

  /** The diagram is loaded again, and the server may not know the revisions any more. */
  askAgain(): void {
    this.isChecked = false;
    this.#checkedAtRevision = null;
  }

  find(batchId: Id): LiveWaitingChange | undefined {
    return this.#changes.find(({ message }) => message.batch_id === batchId);
  }

  /** The server has answered it. */
  answered(batchId: Id): void {
    this.#changes = this.#changes.filter(({ message }) => message.batch_id !== batchId);
  }
}

/** What to tell of a kept change that the server refused, as the core tells of its own. */
export function keptNotApplied(
  { message, label, turned, written_text }: LiveWaitingChange,
  { batch_id, code, message: reason, details }: LiveRefusedMessage,
): LiveNotApplied {
  // No editor has typed code of a page that is gone, so the notice has it.
  const writtenText =
    "code_changes" in message
      ? message.code_changes
          .map(({ insert }) => insert)
          .filter((insert) => insert.trim() !== "")
          .join("\n")
      : written_text;
  return {
    batch_id,
    label,
    code,
    message: reason,
    ...(details === undefined ? {} : { details }),
    ...(turned === undefined ? {} : { turned }),
    ...(writtenText === undefined || writtenText === "" ? {} : { written_text: writtenText }),
  };
}
