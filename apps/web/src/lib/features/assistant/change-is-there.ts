// Whether the diagram has the changes of a finding already (AI-04.5), asked of the core. A change that is
// there and would only be made again lists nothing. What adds or deletes an object does not even run a
// second time: the object is there with its id, which it got once and for good, or it is gone.
import type { Operation } from "@dbtablesketch/core-protocol";

import type {
  CheckedChanges,
  FailedOperation,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import type { PatchReview } from "#lib/features/change-review/reviewed-changes.ts";

/** `checked` is what the core says of all operations; the rest of them is asked for in turn. */
export async function isChangeThere(
  operations: readonly Operation[],
  checked: CheckedChanges,
  checkOperations: (operations: Operation[]) => Promise<CheckedChanges>,
): Promise<boolean> {
  let remaining = [...operations];
  let answered = checked;
  while (!("answer" in answered)) {
    const { failed } = answered;
    const operation = failed === null ? undefined : remaining[failed.index];
    if (failed === null || operation === undefined || !isDoneAlready(operation, failed)) {
      return false;
    }
    remaining = remaining.toSpliced(failed.index, 1);
    if (remaining.length === 0) {
      return true;
    }
    answered = await checkOperations(remaining);
  }
  return listsNothing(answered.answer);
}

/** Whether an operation failed since what it adds is there, or what it deletes is gone. */
function isDoneAlready(operation: Operation, { code, objectId }: FailedOperation): boolean {
  switch (code) {
    case "conflict":
      return addedId(operation) === objectId;
    case "not_found":
      return operation.op.endsWith(".delete") && "id" in operation && operation.id === objectId;
    default:
      return false;
  }
}

/** The id of the object that an operation adds; null when it adds none. */
function addedId(operation: Operation): string | null {
  switch (operation.op) {
    case "schema.add":
      return operation.schema.id;
    case "enum.add":
      return operation.enum.id;
    case "table.add":
      return operation.table.id;
    case "table.duplicate":
      return operation.new_id;
    case "column.add":
      return operation.column.id;
    case "index.add":
      return operation.index.id;
    case "check.add":
      return operation.check.id;
    case "relationship.add":
      return operation.relationship.id;
    case "group.add":
      return operation.group.id;
    case "note.add":
      return operation.note.id;
    default:
      return null;
  }
}

function listsNothing({ added, changed, removed, schemas, layout_changes }: PatchReview): boolean {
  const lists = [added, changed, removed, schemas.added, schemas.changed, schemas.removed];
  return layout_changes.length === 0 && lists.every((list) => list.length === 0);
}
