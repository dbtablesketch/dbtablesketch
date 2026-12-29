// The port the dialog of Take to your AI reads the diagram through (AI-10): the design preview and the
// real editor each supply one.
import type { Dialect, Scope } from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

export type TakeToAiSource = {
  readonly dialect: Dialect;
  /** Markdown for AI (EX-10) of the scope with the ids of its objects (MC-03.3). */
  readSchema: (scope: Scope) => Promise<string>;
};

/** What of the diagram is selected; a group counts with the tables it brings along. */
export type SelectionToTake = {
  ids: readonly string[];
  tableCount: number;
  groupCount: number;
  noteCount: number;
};

/** The selected tables, groups and notes of the editor's diagram. */
export function selectionToTakeOf(
  selectedIds: readonly string[],
  index: Pick<DiagramIndex, "get" | "tablesOf">,
): SelectionToTake {
  const idsOf = (kind: "table" | "group" | "note") =>
    selectedIds.filter((id) => index.get(id)?.kind === kind);
  const [tableIds, groupIds, noteIds] = [idsOf("table"), idsOf("group"), idsOf("note")];
  const tableIdsInGroups = groupIds.flatMap((id) => index.tablesOf(id).map((table) => table.id));
  return {
    ids: [...tableIds, ...groupIds, ...noteIds],
    tableCount: new Set([...tableIds, ...tableIdsInGroups]).size,
    groupCount: groupIds.length,
    noteCount: noteIds.length,
  };
}

/** The schema as a core session writes it. */
export async function schemaWithIds(
  session: Pick<CoreSession, "exportFile">,
  scope: Scope,
): Promise<string> {
  const { bytes } = await session.exportFile("markdown_ai", scope, { with_ids: true });
  return new TextDecoder().decode(bytes);
}
