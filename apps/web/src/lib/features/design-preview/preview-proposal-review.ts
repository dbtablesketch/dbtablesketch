// A made-up proposal of the design preview, tried by a real core on the preview's own diagram: what its
// review shows, also when it does not fit (PR-05.2).
import { CoreRequestError } from "#lib/core";
import { namesIn } from "#lib/features/change-review/object-names.ts";
import type { Proposal } from "#lib/features/proposals/proposal.ts";
import { describeMisfit, firstNames } from "#lib/features/proposals/proposal-review.ts";
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { reviewPreviewChanges, type PreviewReview } from "./preview-changes.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";
import { previewProposalPatch } from "./preview-proposal-changes.ts";

type TriedProposal = Omit<PreviewReview, "onEnd" | "proposal">;

export async function tryPreviewProposal(
  diagram: PreviewDiagram,
  { id: proposalId, title }: Proposal,
  startSession: () => Promise<CoreSession>,
  gridStep: number | null,
): Promise<TriedProposal | { problem: string }> {
  const { ops: operations, first_changes: firstChanges } = previewProposalPatch(proposalId);
  const words = { title, undoLabel: proposalMessages.undoLabel(title) };
  try {
    const patch = { operations, givesIds: false, firstChanges };
    return {
      ...words,
      reviewed: await reviewPreviewChanges(diagram, patch, startSession, gridStep),
    };
  } catch (error) {
    const operationIndex = error instanceof CoreRequestError ? error.details.op_index : null;
    const operation = typeof operationIndex === "number" ? operations[operationIndex] : undefined;
    if (!(error instanceof CoreRequestError) || operation === undefined) {
      return { problem: error instanceof Error ? error.message : String(error) };
    }
    const base = previewDiagramBytes(diagram);
    const firstNameOf = firstNames(firstChanges);
    return {
      ...words,
      reviewed: null,
      unfitting: { base, listed: firstChanges },
      refusal: describeMisfit({
        operation,
        error,
        nameOf: (id) => namesIn(base, [id]).get(id) ?? firstNameOf(id),
      }),
    };
  }
}
