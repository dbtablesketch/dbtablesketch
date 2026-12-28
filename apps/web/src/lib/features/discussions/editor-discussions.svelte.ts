// The discussions of the diagram open in the editor (DS-02): the commands that open them, and the
// panel with its state once it was loaded, which outlives the tab. Nothing of the panel is loaded
// before the tab is first shown (DS-10.6).
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import type { FindDiscussMenuItem } from "#lib/features/canvas-ui/discuss-menu-item.ts";
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import {
  anchorOfSelection,
  createDiscussionCommands,
  createDiscussMenuItems,
  type DiscussionCommandPorts,
} from "./discussion-commands.ts";
import type { OpenedDiscussions } from "./open-discussions.ts";

export type EditorDiscussionsPorts = {
  layout: DiscussionCommandPorts["layout"];
  selection: Pick<SelectionState, "selectedIds">;
  index: Pick<DiagramIndex, "get">;
  /** The person's level on the diagram, null while the server does not have it. */
  level: () => AccessLevel | null;
  /** Loads the panel and who reads it. */
  open: () => Promise<OpenedDiscussions>;
};

export class EditorDiscussions {
  /** The panel and its state, null until they are loaded. */
  opened = $state.raw<OpenedDiscussions | null>(null);
  hasFailed = $state(false);

  readonly commands: EditorCommand[];
  readonly findMenuItem: FindDiscussMenuItem;

  readonly #ports: EditorDiscussionsPorts;
  #isLoading = false;
  /** What a new discussion was asked for before the panel was there. */
  #askedAnchor: DiscussionAnchor | null = null;

  constructor(ports: EditorDiscussionsPorts) {
    this.#ports = ports;
    const commandPorts: DiscussionCommandPorts = {
      layout: ports.layout,
      isOffered: () => this.isOffered,
      canWrite: () => this.level !== "view",
      selectedAnchor: () => this.selectedAnchor,
      startNew: (anchor) => this.startNew(anchor),
    };
    this.commands = createDiscussionCommands(commandPorts);
    this.findMenuItem = createDiscussMenuItems(commandPorts);
  }

  get isOffered(): boolean {
    return this.#ports.level() !== null;
  }

  get level(): AccessLevel {
    return this.#ports.level() ?? "view";
  }

  /** What a new discussion is about, null with several objects selected (DS-02.1). */
  get selectedAnchor(): DiscussionAnchor | null {
    const { selection, index } = this.#ports;
    return anchorOfSelection(selection.selectedIds, (objectId) => index.get(objectId)?.kind);
  }

  /** The name an object has now, null for one that is not in the diagram. */
  nameOf(kind: "table" | "group" | "note", objectId: string): string | null {
    const entry = this.#ports.index.get(objectId);
    return entry?.kind === kind ? entry.name : null;
  }

  /** Opens the tab with an empty field about this; nothing is stored before Send (DS-02.1). */
  startNew(anchor: DiscussionAnchor): void {
    this.#ports.layout.showRightPanelTab("discussions");
    if (this.opened !== null) {
      this.opened.discussions.askForNewThread(anchor);
      return;
    }
    this.#askedAnchor = anchor;
    void this.load();
  }

  /** Loads the panel, once; after a failure the next call tries again. */
  async load(): Promise<void> {
    if (this.opened !== null || this.#isLoading) {
      return;
    }
    this.#isLoading = true;
    this.hasFailed = false;
    try {
      const opened = await this.#ports.open();
      if (this.#askedAnchor !== null) {
        opened.discussions.askForNewThread(this.#askedAnchor);
        this.#askedAnchor = null;
      }
      this.opened = opened;
    } catch {
      this.hasFailed = true;
    } finally {
      this.#isLoading = false;
    }
  }
}
