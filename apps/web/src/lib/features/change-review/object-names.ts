// The names that objects have in a diagram's file, for changes to objects that were deleted since: the
// core's messages have only their ids then.
import type { Id } from "@dbtablesketch/core-protocol";

type NamedObject = { id: Id; name?: string; columns?: NamedObject[]; indexes?: NamedObject[] };

/** The names of these objects, a column's or an index's after its table's (`orders.user_id`). */
export function namesIn(file: ArrayBuffer, ids: Iterable<Id>): Map<Id, string> {
  const { schema } = JSON.parse(new TextDecoder().decode(file)) as {
    schema: Record<string, NamedObject[]>;
  };
  const askedIds = new Set(ids);
  const names = new Map<Id, string>();
  for (const object of Object.values(schema).flat()) {
    if (object.name && askedIds.has(object.id)) {
      names.set(object.id, object.name);
    }
    for (const part of [...(object.columns ?? []), ...(object.indexes ?? [])]) {
      if (part.name && askedIds.has(part.id)) {
        names.set(part.id, `${object.name}.${part.name}`);
      }
    }
  }
  return names;
}
