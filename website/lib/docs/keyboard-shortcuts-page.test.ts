// The keyboard shortcuts page of the user docs says what Help > Keyboard shortcuts in the app
// says: the same areas, actions and keys, written for Windows and Linux and for a Mac.
import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { editorMessages } from "../../../apps/web/src/lib/i18n/editor-messages";

const repositoryFolder = join(import.meta.dir, "..", "..", "..");
const shortcutFormatPath = join(repositoryFolder, "apps/web/src/lib/commands/shortcut-format.ts");
const discussionCommandsPath = join(
  repositoryFolder,
  "apps/web/src/lib/features/discussions/discussion-commands.ts",
);
const shortcutsPage = readFileSync(
  join(repositoryFolder, "docs", "wiki", "editor", "keyboard-shortcuts.md"),
  "utf8",
);

type FormatShortcut = (shortcut: string) => string;
type ShortcutSection = { title: string; shortcuts: [string, string][] };
type ShortcutRow = { action: string; otherKeys: string; appleKeys: string };

const ownNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

afterAll(() => {
  if (ownNavigator) {
    Object.defineProperty(globalThis, "navigator", ownNavigator);
  }
});

/** The app's own key writer on a platform, which it reads from the browser once, when loaded. */
async function shortcutFormatOn(platform: string): Promise<FormatShortcut> {
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: platform },
    configurable: true,
  });
  const shortcutFormat = (await import(`${shortcutFormatPath}?platform=${platform}`)) as {
    formatShortcut: FormatShortcut;
  };
  return shortcutFormat.formatShortcut;
}

/** The shortcuts that only an editor on a server has, which the app shows after the others. */
async function discussionShortcuts(): Promise<ShortcutSection> {
  const discussionCommands = (await import(discussionCommandsPath)) as {
    createDiscussionShortcutSection: (hasThreadTool: boolean) => ShortcutSection;
  };
  return discussionCommands.createDiscussionShortcutSection(true);
}

function writtenKeys(keys: string, formatShortcut: FormatShortcut): string {
  return keys
    .split(" or ")
    .map((keyChoice) => `\`${formatShortcut(keyChoice)}\``)
    .join(" or ");
}

/** The rows of the table under a `## ` heading, without its header. */
function rowsUnder(page: string, heading: string): ShortcutRow[] {
  const section = page.split(/^## /m).find((part) => part.startsWith(`${heading}\n`)) ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) => {
      const [action = "", otherKeys = "", appleKeys = ""] = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      return { action, otherKeys, appleKeys };
    });
}

describe("keyboard shortcuts page", () => {
  test("WS-03.4 the page lists every shortcut the app shows, with Mac and other keys", async () => {
    const formatForOthers = await shortcutFormatOn("Windows");
    const formatForApple = await shortcutFormatOn("Macintosh");
    expect(formatForOthers("Mod+A")).toBe("Ctrl+A");
    expect(formatForApple("Mod+A")).toBe("⌘A");

    const sections = [...editorMessages.shortcutsSheet.sections, await discussionShortcuts()];
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      expect({ area: section.title, rows: rowsUnder(shortcutsPage, section.title) }).toEqual({
        area: section.title,
        rows: section.shortcuts.map(([keys, action]) => ({
          action,
          otherKeys: writtenKeys(keys, formatForOthers),
          appleKeys: writtenKeys(keys, formatForApple),
        })),
      });
    }
  });
});
