// A proposal in the editor's review of changes (PR-03): the patch as the server stored it, tried on the
// diagram as it is now, with what the review says of it. The server applies what it stored, so Apply is
// a request with the digest of what was seen (PR-05.4).
import type { Id, Operation } from "@dbtablesketch/core-protocol";

import type {
  ChangeReviewState,
  Misfit,
  ReviewRequest,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import { proposalMessages as labels } from "#lib/i18n/proposal-messages.ts";
import type { ProposalPatch } from "#lib/server-api/proposals-client.ts";

import type { Proposal } from "./proposal.ts";

export type ProposalToReview = {
  proposal: Pick<Proposal, "title">;
  patch: ProposalPatch;
  /** Whether this person may apply it now; asked again when what it reads changes. */
  isApplyOffered: () => boolean;
  /** Asks what has to be asked before; nothing is applied after a no. */
  askBeforeApplying: () => Promise<boolean>;
  /** Applies what was seen, by the digest of its list, and throws with the reason when it did not. */
  apply: (digest: string) => Promise<void>;
  /** Closes the review when it ends. */
  signal: AbortSignal;
};

/** Shows a proposal until the person applies or closes it. Answers why nothing was shown, or null. */
export async function reviewProposal(
  changeReview: Pick<ChangeReviewState, "show">,
  proposalToReview: ProposalToReview,
): Promise<string | null> {
  const outcome = await changeReview.show(reviewRequestOf(proposalToReview));
  return outcome.outcome === "refused" ? outcome.reason : null;
}

export function reviewRequestOf({
  proposal: { title },
  patch: { ops: operations, first_changes: firstChanges },
  isApplyOffered,
  askBeforeApplying,
  apply,
  signal,
}: ProposalToReview): ReviewRequest {
  return {
    title,
    operations,
    hasOwnIds: true,
    firstChanges,
    nameOf: firstNames(firstChanges),
    describeMisfit,
    changedNotice: labels.diagramChanged,
    undoLabel: labels.undoLabel(title),
    isShownWithoutFit: true,
    isApplyOffered,
    askBeforeApplying,
    applyReviewed: ({ answer }) => apply(answer.digest),
    signal,
  };
}

/** The names that objects had when the proposal was sent, a column's after its table's. */
export function firstNames(
  firstChanges: ProposalPatch["first_changes"],
): (id: Id) => string | null {
  const { added, changed, removed, schemas } = firstChanges;
  const objects = new Map<Id, { name: string | null; table_id?: Id }>(
    [
      ...added,
      ...changed,
      ...removed,
      ...schemas.added,
      ...schemas.changed,
      ...schemas.removed,
    ].map((object) => [object.id, object]),
  );
  return (id) => {
    const object = objects.get(id);
    if (!object?.name) {
      return null;
    }
    const tableName =
      object.table_id === undefined ? null : (objects.get(object.table_id)?.name ?? null);
    return tableName === null ? object.name : `${tableName}.${object.name}`;
  };
}

type ObjectKind = keyof typeof labels.kinds;

/** The core's word for what it did not find, as in "Table 0195 does not exist". */
const missingObject = /^([A-Z][a-z]+) (.*) does not exist$/s;

/** "Add column discount: the table orders was deleted." (PR-05.2) */
export function describeMisfit({ operation, error, nameOf }: Misfit): string {
  const { id } = error.details;
  const name = typeof id === "string" ? nameOf(id) : null;
  const [, foundKind = ""] = missingObject.exec(error.message) ?? [];
  const kind = foundKind.toLowerCase();
  const reason =
    error.code === "not_found" && name !== null && isObjectKind(kind)
      ? labels.wasDeleted(labels.kinds[kind], name)
      : error.message;
  return labels.misfit(operationText(operation, nameOf), reason);
}

const isObjectKind = (kind: string): kind is ObjectKind => Object.hasOwn(labels.kinds, kind);

/** What an operation does to which object: "Add column discount". */
export function operationText(operation: Operation, nameOf: (id: Id) => string | null): string {
  const { operations, kinds } = labels;
  const [kind = "", action = ""] = operation.op.split(".");
  if (!isObjectKind(kind)) {
    return kind === "layout" ? operations.layout : operations.objects;
  }
  const words = (operations as Record<string, unknown>)[action];
  const fields = operation as unknown as Record<string, unknown>;
  // What an operation adds stands under its kind, with its name; anything else is named by its id.
  const added = fields[kind] as { name?: unknown } | undefined;
  const name =
    action === "add" ? added?.name : typeof fields.id === "string" ? nameOf(fields.id) : null;
  const object = typeof name === "string" && name !== "" ? `${kinds[kind]} ${name}` : kinds[kind];
  return typeof words === "function"
    ? (words as (object: string) => string)(object)
    : operations.objects;
}
