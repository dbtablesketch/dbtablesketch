// The editor's part of discussions, only in the build for a server (DS-07.6): the build's constant is
// read here, so the static build has none of it. The panel itself is loaded when its tab is first
// shown (DS-10.6).
import MapPinIcon from "@lucide/svelte/icons/map-pin";
import MapPinPlusIcon from "@lucide/svelte/icons/map-pin-plus";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import CanvasThreadsTab from "#lib/features/canvas-threads/canvas-threads-tab.svelte";
import { threadCursor } from "#lib/features/canvas-threads/thread-cursor.ts";
import { threadToolShortcut } from "#lib/features/canvas-threads/thread-tool-command.ts";
import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";
import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";

import { takeAskedDiscussion } from "./discussion-address.ts";
import { createDiscussionShortcutSection } from "./discussion-commands.ts";
import DiscussionsTab from "./discussions-tab.svelte";
import LeaveUnsentTextDialog from "./leave-unsent-text-dialog.svelte";
import { EditorDiscussions, type EditorDiscussionsPorts } from "./editor-discussions.svelte.ts";
import { tellOfAttaching } from "./tell-of-attaching.ts";

/** Loaded when the Thread tool is first chosen (DS-13.6). */
const loadNewThread = async () =>
  (await import("#lib/features/canvas/new-thread-on-canvas.svelte")).default;

/** Loaded when a canvas thread is first opened or put (DS-13.6). */
const loadThreadBubble = async () =>
  (await import("#lib/features/canvas/open-thread-on-canvas.svelte")).default;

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
        shortcutSection: createDiscussionShortcutSection,
        /** The Thread tool's button and pointer (DS-11.1). */
        threadTool: {
          label: canvasThreadCommandMessages.thread,
          title: `${canvasThreadCommandMessages.thread} (${threadToolShortcut})`,
          Icon: MapPinPlusIcon,
          cursor: threadCursor,
        },
        /** The button of Show threads beside that of Show comments (DS-13.5). */
        threadsSwitch: { label: canvasThreadCommandMessages.showThreads, Icon: MapPinIcon },
        loadNewThread,
        loadThreadBubble,
        /** Loaded once the diagram has a canvas thread. */
        loadThreadPins: async () =>
          (await import("#lib/features/canvas/thread-pins-on-canvas.svelte")).default,
        DiscussionsTab,
        /** The right panel's tab of the canvas threads (DS-12.5). */
        CanvasThreadsTab,
        threadsLabel: canvasThreadCommandMessages.threads,
        unreadThreadsNote: canvasThreadCommandMessages.unread,
        LeaveUnsentTextDialog,
        /** Reads the link to a discussion (DS-02.5). */
        takeAsked: takeAskedDiscussion,
        /** Loaded once something has a badge, so a diagram without discussions has none of it. */
        loadBadges: async () =>
          (await import("#lib/features/canvas/discussion-badges-on-canvas.svelte")).default,
        unreadNote: discussionCommandMessages.unread,
        create: (
          { diagramId, diagramPath, whenStored }: OpenDiagram,
          ports: Omit<
            EditorDiscussionsPorts,
            | "open"
            | "readSummary"
            | "loadNewThread"
            | "tellOfThreadTool"
            | "loadThreadBubble"
            | "tellThreadNotLoaded"
            | "tellOfPin"
          >,
        ) =>
          new EditorDiscussions({
            ...ports,
            loadNewThread,
            tellOfThreadTool: {
              notLoaded: () => toast.error(canvasThreadCommandMessages.notLoaded),
              cannotPlace: () => toast(canvasThreadCommandMessages.cannotPlace),
            },
            loadThreadBubble,
            tellThreadNotLoaded: () => toast.error(canvasThreadCommandMessages.threadNotLoaded),
            tellOfPin: tellOfAttaching,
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
