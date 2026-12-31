// What the command palette (NV-03) shows, given by each editor: actions in order, tables, and a
// column finder for the search.
import type { EditorCommand } from "#lib/commands/command-registry.ts";

export type PaletteAction = {
  key: string;
  label: string;
  shortcut?: string;
  /** Why it cannot run now, for one that is listed all the same. */
  problem?: string;
  run: () => void;
};
export type PaletteTable = { id: string; name: string; columnCount: number };
export type PaletteColumn = {
  id: string;
  tableId: string;
  tableName: string;
  name: string;
  type: string;
};
/** Finds columns for a search; may answer later (the real editor asks the core). */
export type PaletteColumnFinder = (search: string) => PaletteColumn[] | Promise<PaletteColumn[]>;

/**
 * The menu commands that can run now, as palette actions, leaving out `skippedIds`, and those that are
 * listed with the reason why they cannot.
 */
export function commandActions(
  commands: EditorCommand[],
  skippedIds: ReadonlySet<string> = new Set(),
): PaletteAction[] {
  return commands
    .filter((command) => command.run && !skippedIds.has(command.id))
    .filter((command) => command.isOffered?.() ?? true)
    .map((command) => ({ command, isAvailable: command.isAvailable?.() ?? true }))
    .filter(({ command, isAvailable }) => isAvailable || command.isListedWhileUnavailable)
    .map(({ command, isAvailable }) => ({
      key: `command:${command.id}`,
      label: command.label,
      shortcut: command.shortcut,
      problem: isAvailable ? undefined : (command.unavailableReason?.() ?? ""),
      run: () => command.run?.(),
    }));
}
