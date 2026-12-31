// What the design preview reviews: its own changes (`?show=changes`), and those of an answer pasted
// into Take to your AI. A core tries them on the preview's own diagram, so what the review shows is
// what the core answers.
import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";
import type { Snippet } from "svelte";

import {
  operationIndexOf,
  type ReviewOutcome,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import type {
  ChangesThatDoNotFit,
  ListedChanges,
} from "#lib/features/change-review/meant-changes.ts";
import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import { changeReviewStateMessages as labels } from "#lib/i18n/change-review-state-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";

/** A review of a proposal is somebody's decision, which its head above the changes says and asks. */
type ProposalParts = {
  about: Snippet;
  isApplyOffered: () => boolean;
  /** Asks the person what the editor asks before Apply. After a no all stays as it is. */
  askBeforeApplying: () => Promise<boolean>;
};

/** A review over the preview, until `onEnd` says that it was applied or closed. */
export type PreviewReview = {
  title: string;
  undoLabel: string;
  /** Null for changes that do not run, with what was meant by them and why they do not. */
  reviewed: ReviewedPatch | null;
  unfitting?: ChangesThatDoNotFit;
  refusal?: string;
  proposal?: ProposalParts;
  onEnd: (outcome: "applied" | "closed") => void;
};

/** The preview's diagram as it is now, and what the core says the changes do to it. */
export async function reviewPreviewChanges(
  diagram: PreviewDiagram,
  {
    operations,
    givesIds,
    firstChanges,
  }: { operations: Operation[]; givesIds: boolean; firstChanges?: ListedChanges },
  startSession: () => Promise<CoreSession>,
  gridStep: number | null,
): Promise<ReviewedPatch> {
  const base = previewDiagramBytes(diagram);
  const session = await startSession();
  try {
    await session.open(base, "dbtablesketch");
    return {
      base,
      answer: await session.reviewPatch({
        ops: operations,
        gives_ids: givesIds,
        ...(firstChanges === undefined ? {} : { first_changes: firstChanges }),
        snap_step: gridStep,
      }),
    };
  } finally {
    session.close();
  }
}

/** Why changes were not reviewed, in the editor's words. */
export function refusedChanges(error: unknown): ReviewOutcome {
  const message = error instanceof Error ? error.message : String(error);
  const operationIndex = operationIndexOf(error);
  return {
    outcome: "refused",
    reason: operationIndex === null ? message : labels.doesNotFit(operationIndex + 1, message),
    operationIndex,
  };
}

/** Makes the reviewed changes on the preview as one undo step. */
export function applyPreviewChanges(
  diagram: PreviewDiagram,
  { answer }: ReviewedPatch,
  undoLabel: string,
): void {
  const read = readDiagramFile(answer.bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  diagram.applyCode(
    previewObjectsFromDocument(read.diagram, allObjectIds(read.diagram)),
    undoLabel,
  );
}

function allObjectIds({ schema }: Diagram): string[] {
  return [
    ...schema.schemas,
    ...schema.enums,
    ...schema.tables,
    ...schema.relationships,
    ...schema.groups,
    ...schema.notes,
  ].map(({ id }) => id);
}
