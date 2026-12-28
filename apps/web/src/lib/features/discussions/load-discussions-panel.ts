// The editor's part of discussions, only in the build for a server (DS-07.6): the build's constant is
// read here, so the static build has none of it. The panel itself is loaded when its tab is first
// shown (DS-10.6).
import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";

import { takeAskedDiscussion } from "./discussion-address.ts";
import { createDiscussionShortcutSection } from "./discussion-commands.ts";
import DiscussionsTab from "./discussions-tab.svelte";
import LeaveUnsentTextDialog from "./leave-unsent-text-dialog.svelte";
import { EditorDiscussions, type EditorDiscussionsPorts } from "./editor-discussions.svelte.ts";

type OpenDiagram = {
  diagramId: string;
  diagramPath: string;
  /** Resolves once the server has the changes made so far, or cannot have them now. */
  whenStored: () => Promise<void>;
};

export const discussionsInEditor =
  __APP_MODE__ === "server"
    ? {
        label: discussionCommandMessages.discussions,
        shortcutSection: createDiscussionShortcutSection(),
        DiscussionsTab,
        LeaveUnsentTextDialog,
        /** Reads the link to a discussion (DS-02.5). */
        takeAsked: takeAskedDiscussion,
        /** Loaded once something has a badge, so a diagram without discussions has none of it. */
        loadBadges: async () =>
          (await import("#lib/features/canvas/discussion-badges-on-canvas.svelte")).default,
        unreadNote: discussionCommandMessages.unread,
        create: (
          { diagramId, diagramPath, whenStored }: OpenDiagram,
          ports: Omit<EditorDiscussionsPorts, "open" | "readSummary">,
        ) =>
          new EditorDiscussions({
            ...ports,
            readSummary: async () =>
              (await import("./read-discussion-summary.ts")).readDiscussionSummary(diagramId),
            open: async (onChange) =>
              (await import("./open-discussions.ts")).openDiscussions(
                diagramId,
                diagramPath,
                whenStored,
                onChange,
              ),
          }),
      }
    : undefined;
