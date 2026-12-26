// What a newer save left as it was keeps its objects, so the docs that are open draw only what
// changed (DC-01.4): most saves of a large diagram change one table, or only where tables are.
import { isSame } from "#lib/state/is-same.ts";
import { nextTask } from "#lib/state/next-task.ts";

import type { DocsDescription, DocsTable } from "./docs-description.ts";

/** The most tables a task compares, so that a page that is open never waits long. */
const tablesPerTask = 500;

/**
 * The newer description, with every table, or all of it, that says the same as before kept. A large
 * diagram is compared in several tasks.
 */
export async function keepUnchangedDocs(
  shown: DocsDescription | null,
  newer: DocsDescription,
): Promise<DocsDescription> {
  if (shown === null) {
    return newer;
  }
  const shownTables = new Map(shown.tables.map((table) => [table.id, table]));
  const keptTables = new Map<string, DocsTable>();
  for (const [position, table] of newer.tables.entries()) {
    if (position > 0 && position % tablesPerTask === 0) {
      await nextTask();
    }
    const shownTable = shownTables.get(table.id);
    const isKept = shownTable !== undefined && isSame(shownTable, table);
    keptTables.set(table.id, isKept ? shownTable : table);
  }
  const keep = (tables: readonly DocsTable[]) => tables.map(({ id }) => keptTables.get(id)!);
  const kept: DocsDescription = {
    ...newer,
    tables: keep(newer.tables),
    sections: newer.sections.map((section) => ({
      ...section,
      groups: section.groups.map((group) => ({ ...group, tables: keep(group.tables) })),
    })),
  };
  return isSame(shown, kept) ? shown : kept;
}
