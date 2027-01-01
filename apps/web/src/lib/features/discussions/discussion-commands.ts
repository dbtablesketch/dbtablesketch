// Every way to open the Discussions tab (DS-02.1, DS-02.2) and the switch of the badges (DS-08.1): the
// commands, the canvas menu's item and their lines in the shortcuts sheet, shared by the editor and the
// design preview. Only an editor with discussions registers them.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import type {
  DiscussMenuItem,
  FindDiscussMenuItem,
} from "#lib/features/canvas-ui/discuss-menu-item.ts";
import { threadToolShortcut } from "#lib/features/canvas-threads/thread-tool-command.ts";
import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";
import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

export const discussionsShortcut = "Mod+;";
export const newDiscussionShortcut = "Mod+Shift+;";
export const discussionBadgesShortcut = "Mod+Alt+;";

export type ShortcutSection = { title: string; shortcuts: [string, string][] };

/**
 * Made by a function, so a build without discussions keeps none of their words. The Thread tool is in it
 * where the person has it (DS-11.4).
 */
export function createDiscussionShortcutSection(hasThreadTool = false): ShortcutSection {
  return {
    title: discussionCommandMessages.discussions,
    shortcuts: [
      [discussionsShortcut, discussionCommandMessages.showOrHide],
      [newDiscussionShortcut, discussionCommandMessages.newDiscussion],
      [discussionBadgesShortcut, discussionCommandMessages.showOrHideBadges],
      ...(hasThreadTool
        ? [[threadToolShortcut, canvasThreadCommandMessages.thread] satisfies [string, string]]
        : []),
    ],
  };
}

export type DiscussionCommandPorts = {
  layout: Pick<
    LayoutState,
    | "isRightPanelOpen"
    | "rightPanelTab"
    | "setRightPanelOpen"
    | "showRightPanelTab"
    | "areDiscussionBadgesShown"
    | "toggleDiscussionBadges"
  >;
  /** Whether the diagram has discussions now: one that was never saved has none. */
  isOffered: () => boolean;
  /** Whether the person's level lets them start one (DS-06.6). */
  canWrite: () => boolean;
  /** What a new one is about by the selection, null with several objects selected. */
  selectedAnchor: () => DiscussionAnchor | null;
  /** Opens the tab with the field for a new one. */
  startNew: (anchor: DiscussionAnchor) => void;
};

/** What is selected as what a new discussion is about: one object, else the whole diagram. */
export function anchorOfSelection(
  selectedIds: readonly string[],
  findKind: (objectId: string) => "table" | "group" | "note" | undefined,
): DiscussionAnchor | null {
  const [selectedId, ...otherIds] = selectedIds;
  if (otherIds.length > 0) {
    return null;
  }
  const kind = selectedId === undefined ? undefined : findKind(selectedId);
  return selectedId === undefined || kind === undefined
    ? { kind: "diagram" }
    : { kind, id: selectedId };
}

export function createDiscussionCommands(ports: DiscussionCommandPorts): EditorCommand[] {
  const { layout, isOffered, canWrite, selectedAnchor, startNew } = ports;
  const isShown = () => layout.isRightPanelOpen && layout.rightPanelTab === "discussions";
  return [
    {
      id: "view.discussions",
      label: discussionCommandMessages.discussions,
      shortcut: discussionsShortcut,
      worksWhileTyping: true,
      isAvailable: isOffered,
      isChecked: isShown,
      closesMenu: true,
      run: () => {
        if (isShown()) {
          layout.setRightPanelOpen(false);
        } else {
          layout.showRightPanelTab("discussions");
        }
      },
    },
    {
      id: "discussions.new",
      label: discussionCommandMessages.newDiscussion,
      shortcut: newDiscussionShortcut,
      worksWhileTyping: true,
      isAvailable: () => isOffered() && canWrite() && selectedAnchor() !== null,
      unavailableReason: () => {
        if (!isOffered()) {
          return null;
        }
        return canWrite()
          ? discussionCommandMessages.selectOne
          : discussionCommandMessages.cannotStart;
      },
      run: () => {
        const anchor = selectedAnchor();
        if (anchor !== null) {
          startNew(anchor);
        }
      },
    },
    {
      id: "view.discussionBadges",
      label: discussionCommandMessages.showBadges,
      shortcut: discussionBadgesShortcut,
      isAvailable: isOffered,
      isChecked: () => layout.areDiscussionBadgesShown,
      run: () => layout.toggleDiscussionBadges(),
    },
  ];
}

/** Discuss for what was right-clicked, which need not be what is selected on the empty canvas. */
export function createDiscussMenuItems(ports: DiscussionCommandPorts): FindDiscussMenuItem {
  const { isOffered, canWrite, selectedAnchor, startNew } = ports;
  return (kind, targetId): DiscussMenuItem | undefined => {
    if (!isOffered() || !canWrite() || kind === "relationship") {
      return undefined;
    }
    if (kind === "canvas") {
      const isWhatTheKeyDoes = selectedAnchor()?.kind === "diagram";
      return {
        label: discussionCommandMessages.discussDiagram,
        shortcut: isWhatTheKeyDoes ? newDiscussionShortcut : undefined,
        problem: null,
        run: () => startNew({ kind: "diagram" }),
      };
    }
    const discuss = {
      label: discussionCommandMessages.discuss,
      shortcut: newDiscussionShortcut,
    };
    if (kind === "tables") {
      return { ...discuss, problem: discussionCommandMessages.selectOne, run: () => {} };
    }
    return targetId === undefined
      ? undefined
      : { ...discuss, problem: null, run: () => startNew({ kind, id: targetId }) };
  };
}
