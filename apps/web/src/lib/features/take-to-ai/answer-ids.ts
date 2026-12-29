// Whether changes were written for another diagram (AI-10.6): they name objects, and none of those
// is in this one. When some are, the diagram has changed since it was copied, and the core's own
// words name the object that is no longer there (D4).
import type { Diagram, Id, Operation } from "@dbtablesketch/core-protocol";

/** The ids that a value names in these fields, however deep. */
function collectIds(value: unknown, isIdField: (field: string) => boolean, ids: Set<Id>): void {
  if (typeof value !== "object" || value === null) {
    return;
  }
  for (const [field, inner] of Object.entries(value)) {
    if (!Array.isArray(value) && isIdField(field)) {
      for (const id of [inner].flat()) {
        if (typeof id === "string") {
          ids.add(id);
        }
      }
    }
    collectIds(inner, isIdField, ids);
  }
}

const isOwnIdField = (field: string) => field === "id";
/** `ids`, `table_id`, `member_ids` and the like; never `new_id`, which a copy gets. */
const isReferenceField = (field: string) =>
  field === "ids" || (/_ids?$/.test(field) && field !== "new_id");

/** The ids the operations name but do not give to anything they add. */
function idsFromOutside(operations: readonly Operation[]): Id[] {
  const named = new Set<Id>();
  const made = new Set<Id>();
  for (const operation of operations) {
    collectIds(operation, isReferenceField, named);
    // In what is added an `id` is a new one, everywhere else it is that of an object.
    collectIds(operation, isOwnIdField, operation.op.endsWith(".add") ? made : named);
    if (operation.op === "table.duplicate") {
      made.add(operation.new_id);
      for (const newId of Object.values(operation.id_map ?? {})) {
        made.add(newId as Id);
      }
    }
  }
  return [...named].filter((id) => !made.has(id));
}

export function isForAnotherDiagram(operations: readonly Operation[], diagram: Diagram): boolean {
  const outsideIds = idsFromOutside(operations);
  const diagramIds = new Set<Id>();
  collectIds(diagram.schema, isOwnIdField, diagramIds);
  return outsideIds.length > 0 && !outsideIds.some((id) => diagramIds.has(id));
}
