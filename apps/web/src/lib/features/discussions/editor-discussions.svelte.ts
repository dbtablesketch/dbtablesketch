// The discussions of the diagram open in the editor (DS-02): the commands that open them, their numbers
// (DS-03), and the panel with its state once it was loaded, which outlives the tab. Nothing of the
// panel is loaded before the tab is first shown (DS-10.6).
import type { Id, IndexEntry } from "@dbtablesketch/core-protocol";
import { untrack } from "svelte";
import { on } from "svelte/events";
import { SvelteMap } from "svelte/reactivity";

import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
import {
  ThreadTool,
  type ThreadToolPorts,
} from "#lib/features/canvas-threads/thread-tool.svelte.ts";
import { threadToolCommand } from "#lib/features/canvas-threads/thread-tool-command.ts";
import type { FindDiscussMenuItem } from "#lib/features/canvas-ui/discuss-menu-item.ts";
import type {
  AnchorNumbers,
  DiscussedObjectId,
  DiscussionAnchor,
  DiscussionSummary as SummaryAnswer,
  PinnedThread,
} from "#lib/server-api/discussions-client.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import {
  anchorOfSelection,
  createDiscussionCommands,
  createDiscussMenuItems,
  type DiscussionCommandPorts,
} from "./discussion-commands.ts";
import type { FoundObject } from "./discussion-object.ts";
import type { DiscussionsEnd } from "./discussion-rights.ts";
import { DiscussionSummary } from "./discussion-summary.svelte.ts";
import type { DiscussionsState } from "./discussions-state.svelte.ts";
import { pollWhileVisible } from "./discussion-polling.ts";
import { LiveDiscussions } from "./live-discussions.svelte.ts";
import type { OpenedDiscussions } from "./open-discussions.ts";

export type EditorDiscussionsPorts = {
  layout: DiscussionCommandPorts["layout"];
  selection: Pick<SelectionState, "selectedIds">;
  index: Pick<DiagramIndex, "get">;
  /** Whether the index is that of the open diagram, which it is not while one is being loaded. */
  isIndexLoaded: () => boolean;
  /** The person's level on the diagram, null while the server does not have it. */
  level: () => AccessLevel | null;
  /** Whether the diagram was deleted or is out of the person's reach. */
  isAccessEnded: () => boolean;
  readSummary: () => Promise<SummaryAnswer>;
  /** The canvas of the editor, which has the chosen tool. */
  canvas: ThreadToolPorts["canvas"];
  whenCanvasShown: ThreadToolPorts["whenCanvasShown"];
  /** Loads what the Thread tool shows and takes its input with. */
  loadNewThread: () => Promise<unknown>;
  tellOfThreadTool: { notLoaded: () => void; cannotPlace: () => void };
  /** Loads the panel and who reads it. `onChange` is to be called after each own write and read mark. */
  open: (onChange: () => void) => Promise<OpenedDiscussions>;
};

/** An object of the diagram with open discussions, and how many. */
export type ObjectNumbers = AnchorNumbers & { anchor: DiscussedObjectId };

export class EditorDiscussions {
  /** The panel and its state, null until they are loaded. */
  opened = $state.raw<OpenedDiscussions | null>(null);
  hasFailed = $state(false);

  readonly summary: DiscussionSummary;
  /** What the live connection says of them (RT-03). */
  readonly live: LiveDiscussions;

  readonly commands: EditorCommand[];
  readonly findMenuItem: FindDiscussMenuItem;
  /** Puts canvas threads (DS-11). */
  readonly threadTool: ThreadTool;

  readonly #ports: EditorDiscussionsPorts;
  /** What was deleted since the page was opened, by its id. One that came back is in the index again. */
  readonly #deletedObjects = new SvelteMap<Id, { lastName: string; deletedBy: string | null }>();
  #loading: Promise<void> | null = null;
  /** Whether another account signed in in this browser than the one whose diagram this is. */
  #isOtherAccount = $state(false);
  /** The panel from before that, for the same person when they are back. */
  #earlier = $state.raw<OpenedDiscussions | null>(null);
  /** What was asked for before the panel was there. */
  #showAsked: ((discussions: DiscussionsState) => void) | null = null;

  constructor(ports: EditorDiscussionsPorts) {
    this.#ports = ports;
    const canRead = () => this.isOffered && this.end === null;
    this.summary = new DiscussionSummary({ readSummary: ports.readSummary, canRead });
    this.live = new LiveDiscussions({
      summary: this.summary,
      panel: () => this.opened?.discussions ?? null,
      canRead,
    });
    const commandPorts: DiscussionCommandPorts = {
      layout: ports.layout,
      isOffered: () => this.isOffered,
      canWrite: () => this.level !== "view",
      selectedAnchor: () => this.selectedAnchor,
      startNew: (anchor) => this.startNew(anchor),
    };
    this.threadTool = new ThreadTool({
      canvas: ports.canvas,
      canPlace: () => this.isOffered && this.level !== "view",
      load: () => this.#loadThreadTool(),
      whenCanvasShown: ports.whenCanvasShown,
      discussions: () => this.opened?.discussions ?? null,
      showStarted: ({ thread }, pin) => {
        const { id, anchor, lastAnchorName, status, startedBy } = thread;
        this.summary.addCanvasThread({
          ...{ id, anchor, lastAnchorName, pin, status, startedBy },
          lastSpot: null,
          answerCount: 0,
          isUnread: false,
        });
      },
      tellNotLoaded: ports.tellOfThreadTool.notLoaded,
    });
    this.commands = [...createDiscussionCommands(commandPorts), threadToolCommand(this.threadTool)];
    this.findMenuItem = createDiscussMenuItems(commandPorts);
  }

  /** What has a badge while the badges show (DS-03.1, DS-08.1); the whole diagram never has one. */
  readonly discussedObjects: readonly ObjectNumbers[] = $derived.by(() =>
    this.isOffered && this.#ports.layout.areDiscussionBadgesShown
      ? this.summary.anchors.filter(
          (numbers): numbers is ObjectNumbers => numbers.anchor.kind !== "diagram",
        )
      : [],
  );

  /** What has a pin on the canvas (DS-13.6). */
  get pinnedThreads(): readonly PinnedThread[] {
    return this.isOffered ? this.summary.canvasThreads : [];
  }

  /** The loaded panel while an object is chosen for one of its discussions (DS-05.3), else null. */
  get choosing(): OpenedDiscussions | null {
    const { opened } = this;
    return opened === null || opened.discussions.attachMode.thread === null ? null : opened;
  }

  get isOffered(): boolean {
    return this.#ports.level() !== null;
  }

  get level(): AccessLevel {
    return this.end === null ? (this.#ports.level() ?? "view") : "view";
  }

  /** Why nothing is read or written here any more, null while it is. */
  get end(): DiscussionsEnd | null {
    if (this.#isOtherAccount) {
      return "other_account";
    }
    return this.#ports.isAccessEnded() ? "access_ended" : null;
  }

  /** Whether leaving the editor would lose something that was typed and not sent. */
  get hasUnsentText(): boolean {
    const opened = this.opened ?? this.#earlier;
    return opened?.discussions.drafts.hasUnsentText ?? false;
  }

  /**
   * Follows who is signed in. While it is somebody else nothing goes out in their name. Afterwards it
   * is asked who it is now, and only the same person gets back what they had typed.
   */
  followAccount(isOtherAccount: boolean): void {
    const wasOtherAccount = this.#isOtherAccount;
    this.#isOtherAccount = isOtherAccount;
    if (isOtherAccount) {
      // `followDiagram` reads those of whoever is signed in afterwards.
      this.summary.forget();
    }
    if (wasOtherAccount && !isOtherAccount && this.opened !== null) {
      this.#earlier = this.opened;
      this.opened = null;
      void this.load();
    }
  }

  /**
   * Reads the numbers each time the diagram was opened, when the page becomes visible again, and again
   * and again while there is no live connection (RT-03.8). To be called while a component is made;
   * `openCount` is null until the diagram is there.
   */
  followDiagram(openCount: () => number | null): void {
    const readableOpenCount = $derived(this.isOffered && this.end === null ? openCount() : null);
    $effect(() => {
      if (readableOpenCount !== null) {
        untrack(() => void this.summary.read());
      }
    });
    $effect(() =>
      on(document, "visibilitychange", () => {
        if (document.visibilityState === "visible" && readableOpenCount !== null) {
          void this.summary.read();
        }
      }),
    );
    $effect(() =>
      readableOpenCount === null || this.live.isFollowing
        ? undefined
        : pollWhileVisible(() => void this.live.look()),
    );
    $effect(() => {
      if (!this.threadTool.canPlace) {
        untrack(() => {
          // Why the access ended, or the account changed, is said elsewhere.
          if (this.threadTool.takeAway() && this.end === null) {
            this.#ports.tellOfThreadTool.cannotPlace();
          }
        });
      }
    });
  }

  /** What a new discussion is about, null with several objects selected (DS-02.1). */
  get selectedAnchor(): DiscussionAnchor | null {
    const { selection, index } = this.#ports;
    return anchorOfSelection(selection.selectedIds, (objectId) => index.get(objectId)?.kind);
  }

  /** An object with the name it has now, or the one it had when it was deleted here (DS-05.1). */
  findObject(kind: DiscussedObjectId["kind"], objectId: string): FoundObject {
    const entry = this.#ports.index.get(objectId);
    if (entry?.kind === kind) {
      return { state: "there", name: entry.name };
    }
    if (!this.#ports.isIndexLoaded()) {
      return { state: "unknown" };
    }
    const { lastName = null, deletedBy = null } = this.#deletedObjects.get(objectId) ?? {};
    return { state: "deleted", lastName, deletedBy };
  }

  /** Remembers the names of objects that the diagram does not have any more. */
  noteDeleted(entries: readonly IndexEntry[]): void {
    for (const entry of entries) {
      // With its schema, as the server keeps it.
      this.#deletedObjects.set(entry.id, { lastName: shownNameOf(entry), deletedBy: null });
    }
  }

  /** The object that a first message is being written about, null for none (DS-05.5). */
  get newThreadObjectId(): Id | null {
    const anchor = this.opened?.discussions.newThread.anchor;
    return anchor === undefined || anchor.kind === "diagram" ? null : anchor.id;
  }

  /** The table or group that the pin of a new canvas thread is on, null for none. */
  get newCanvasThreadObjectId(): Id | null {
    const anchor = this.threadTool.newPin?.anchor;
    return anchor === undefined || anchor.kind === "diagram" ? null : anchor.id;
  }

  /** Somebody else deleted it, which `noteDeleted` was told already. */
  noteWhoDeleted(objectId: Id, person: string): void {
    const deleted = this.#deletedObjects.get(objectId);
    if (deleted !== undefined) {
      this.#deletedObjects.set(objectId, { ...deleted, deletedBy: person });
    }
  }

  /** Opens the tab with an empty field about this; nothing is stored before Send (DS-02.1). */
  startNew(anchor: DiscussionAnchor): void {
    this.#showInPanel((discussions) => discussions.askForNewThread(anchor));
  }

  /** Opens the tab with this discussion, by the id that a link has (DS-02.5). */
  showThread(threadId: string): void {
    this.#showInPanel((discussions) => discussions.askForThread(threadId));
  }

  /** Opens the tab with the open discussions of an object, as its badge does (DS-03.2). */
  showThreadsOf(object: DiscussedObjectId): void {
    this.#showInPanel((discussions) => discussions.askForThreadsOf(object));
  }

  #showInPanel(show: (discussions: DiscussionsState) => void): void {
    this.#ports.layout.showRightPanelTab("discussions");
    if (this.opened !== null) {
      show(this.opened.discussions);
      return;
    }
    this.#showAsked = show;
    void this.load();
  }

  /** Loads the panel, once; after a failure the next call tries again. Resolves once it is there, or failed. */
  async load(): Promise<void> {
    if (this.opened === null) {
      this.#loading ??= this.#loadPanel();
      await this.#loading;
    }
  }

  async #loadThreadTool(): Promise<boolean> {
    try {
      await Promise.all([this.load(), this.#ports.loadNewThread()]);
    } catch {
      return false;
    }
    return this.opened !== null;
  }

  async #loadPanel(): Promise<void> {
    this.hasFailed = false;
    try {
      const newlyOpened = await this.#ports.open(() => {
        // Else it is told as what others do.
        if (!this.live.isFollowing) {
          void this.summary.read();
        }
      });
      const opened = this.#earlier?.userId === newlyOpened.userId ? this.#earlier : newlyOpened;
      this.#earlier = null;
      this.#showAsked?.(opened.discussions);
      this.#showAsked = null;
      this.opened = opened;
    } catch {
      this.hasFailed = true;
    } finally {
      this.#loading = null;
    }
  }
}
