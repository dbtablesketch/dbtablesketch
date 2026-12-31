// What a change would take away for good (AI-05.2), in the review of changes, on the card of a finding
// and at the assistant's suggestion.
import type { LostKind } from "#lib/features/change-review/change-effects.ts";

const kindNames: Record<LostKind, [one: string, several: string]> = {
  table: ["table", "tables"],
  column: ["column", "columns"],
  relationship: ["relationship", "relationships"],
  enum: ["enum", "enums"],
};

export const changeLossMessages = {
  title: "These would be lost",
  /** Before the names: "2 tables". */
  count: (kind: LostKind, count: number) =>
    `${count.toLocaleString("en")} ${kindNames[kind][count === 1 ? 0 : 1]}`,
  /** After the names that are shown. */
  more: (count: number) => `and ${count.toLocaleString("en")} more`,
  showAll: "Show all names",
};
