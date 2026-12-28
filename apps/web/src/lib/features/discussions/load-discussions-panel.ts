// The editor's part of discussions, only in the build for a server (DS-07.6): the build's constant is
// read here, so the static build has none of it. The panel itself is loaded when its tab is first
// shown (DS-10.6).
import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";

import { createDiscussionShortcutSection } from "./discussion-commands.ts";
import DiscussionsTab from "./discussions-tab.svelte";
import { EditorDiscussions, type EditorDiscussionsPorts } from "./editor-discussions.svelte.ts";

type DiagramPage = { diagramId: string; diagramPath: string };

export const discussionsInEditor =
  __APP_MODE__ === "server"
    ? {
        label: discussionCommandMessages.discussions,
        shortcutSection: createDiscussionShortcutSection(),
        DiscussionsTab,
        create: (
          { diagramId, diagramPath }: DiagramPage,
          ports: Omit<EditorDiscussionsPorts, "open">,
        ) =>
          new EditorDiscussions({
            ...ports,
            open: async () =>
              (await import("./open-discussions.ts")).openDiscussions(diagramId, diagramPath),
          }),
      }
    : undefined;
