// For tests: two diagrams made from the same text differ in their ids alone.
import type { Diagram } from "@dbtablesketch/core-protocol";

/** The diagram's schema and layout with its ids numbered in the order the schema holds them. */
export function withNumberedIds({ schema, layout }: Diagram): Pick<Diagram, "schema" | "layout"> {
  const numbers = new Map<string, string>();
  const collectIds = (value: unknown) => {
    if (typeof value !== "object" || value === null) {
      return;
    }
    if ("id" in value && typeof value.id === "string") {
      numbers.set(value.id, `id-${numbers.size + 1}`);
    }
    // The native core's test reads each object's fields by name, in the alphabet's order.
    for (const key of Object.keys(value).sort(Array.isArray(value) ? () => 0 : undefined)) {
      collectIds((value as Record<string, unknown>)[key]);
    }
  };
  [
    schema.tables,
    schema.relationships,
    schema.groups,
    schema.notes,
    schema.schemas,
    schema.enums,
  ].forEach(collectIds);
  const text = [...numbers].reduce(
    (replaced, [id, number]) => replaced.replaceAll(`"${id}"`, `"${number}"`),
    JSON.stringify({ schema, layout }),
  );
  return JSON.parse(text) as Pick<Diagram, "schema" | "layout">;
}
