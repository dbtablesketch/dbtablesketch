// The assistant of the diagram open in the editor (AI-01): whether this person has one here, the
// commands that open it, and the panel with its chat once it was loaded, which outlives the tab. The tab,
// the menus and the commands all go by `isOffered`, and nothing of the panel is loaded before the tab is
// first shown.
import { untrack } from "svelte";

import type { EditorCommand } from "#lib/commands/command-registry.ts";
import type { AssistantAccess, ShownProvider } from "#lib/server-api/shown-provider-client.ts";

import { createAssistantCommands } from "./assistant-commands.ts";
import { AssistantOpening, type AssistantLayout } from "./assistant-opening.svelte.ts";
import type { TableWithFindings } from "./finding-badges.ts";
import type { AssistantChatSurroundings, OpenedAssistant } from "./open-assistant.ts";
import { createOwnKeyCommand } from "./own-key-command.ts";

export type EditorAssistantPorts = Omit<AssistantChatSurroundings, "readProvider"> & {
  layout: AssistantLayout;
  tableCount: () => number;
  /** Whether the person may change the open diagram; false until that is known (AI-01.5). */
  mayEdit: () => boolean;
  readAssistantAccess: () => Promise<AssistantAccess>;
  /** Opens the section of the person's settings with their own key (AI-13.6). */
  openOwnKeySettings: () => void;
  /** Deletes what this browser keeps of the account's chat about the diagram. */
  forgetChat: (accountId: string) => Promise<void>;
  /** Loads the panel. */
  open: (
    shownProvider: ShownProvider,
    surroundings: AssistantChatSurroundings,
  ) => Promise<OpenedAssistant>;
};

export class EditorAssistant {
  /** The panel and its chat, null until they are loaded. */
  opened = $state.raw<OpenedAssistant | null>(null);
  hasFailed = $state(false);
  isLoading = $state(false);

  readonly opening: AssistantOpening;
  readonly commands: EditorCommand[];

  readonly #ports: EditorAssistantPorts;
  /** Whose questions go where; null while there is no assistant or that is not known. */
  #shownProvider = $state.raw<ShownProvider | null>(null);
  /** Whether a key of the person's own would bring an assistant, or take the place of the instance's. */
  #canUseOwnKey = $state(false);
  #hasAsked = false;
  /** Whether another account signed in in this browser than the one that opened the diagram. */
  #isOtherAccount = false;
  #isClosed = false;

  constructor(ports: EditorAssistantPorts) {
    this.#ports = ports;
    this.opening = new AssistantOpening(ports.layout, ports);
    this.commands = [
      ...createAssistantCommands(this.opening, () => this.isOffered),
      createOwnKeyCommand(ports.openOwnKeySettings, () => this.isOwnKeyOffered),
    ];
  }

  /** Whether there is an assistant, and this person may ask it about this diagram. */
  get isOffered(): boolean {
    return this.#shownProvider !== null && this.#ports.mayEdit();
  }

  /** Whether there is none, and the person could have one with a key of their own (AI-13.6). */
  get isOwnKeyOffered(): boolean {
    return this.#shownProvider === null && this.#canUseOwnKey && this.#ports.mayEdit();
  }

  /**
   * How many findings each table has a badge for on the canvas (AI-04.2). The chat is read when its tab is
   * first shown (AI-01.7), so there is none before.
   */
  readonly findingCounts: ReadonlyMap<string, number> = $derived.by(
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never changed
    () => new Map(this.#tablesWithFindings().map((table) => [table.tableId, table.findingCount])),
  );

  /** Opens the first card about a table, as its badge does. */
  showFindingOf(tableId: string): void {
    const table = this.#tablesWithFindings().find((found) => found.tableId === tableId);
    if (table) {
      this.opening.showFinding(table.first);
    }
  }

  #tablesWithFindings(): readonly TableWithFindings[] {
    return this.isOffered ? (this.opened?.chat.tablesWithFindings ?? []) : [];
  }

  /**
   * Asks once whether there is an assistant, as soon as the person may edit the diagram, and ends the
   * answer that runs when they may not any more. To be called while a component is made.
   */
  followDiagram(): void {
    const mayEdit = $derived(this.#ports.mayEdit());
    $effect(() => {
      if (mayEdit && !this.#hasAsked) {
        this.#hasAsked = true;
        untrack(() => void this.findProvider());
      }
    });
    $effect(() => {
      if (!this.isOffered) {
        untrack(() => this.opened?.chat.dropAnswer());
      }
    });
  }

  /**
   * Follows who is signed in. While it is somebody else nothing goes out in their name, and afterwards
   * only the same person gets the chat back.
   */
  followAccount(isOtherAccount: boolean): void {
    const wasOtherAccount = this.#isOtherAccount;
    this.#isOtherAccount = isOtherAccount;
    if (isOtherAccount) {
      this.#shownProvider = null;
      this.#canUseOwnKey = false;
    } else if (wasOtherAccount) {
      void this.findProvider();
    }
  }

  /** Loads the panel, once; after a failure the next call tries again. */
  async load(): Promise<void> {
    const shownProvider = this.#shownProvider;
    if (shownProvider === null || this.opened !== null || this.isLoading) {
      return;
    }
    this.isLoading = true;
    this.hasFailed = false;
    const { isSaved, whenStored, selectedTableIds, changeReview, readDiagram } = this.#ports;
    const { followDiagram, arrange, undoHistory, readAssistantAccess, open } = this.#ports;
    try {
      const opened = await open(shownProvider, {
        isSaved,
        whenStored,
        selectedTableIds,
        changeReview,
        readDiagram,
        followDiagram,
        arrange,
        undoHistory,
        readProvider: async () => {
          const { shownProvider: shownNow } = await readAssistantAccess();
          return shownNow?.accountId === shownProvider.accountId ? shownNow.provider : null;
        },
      });
      if (this.#isClosed || this.#shownProvider?.accountId !== shownProvider.accountId) {
        opened.chat.close();
      } else {
        this.opened = opened;
      }
    } catch {
      this.hasFailed = true;
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * The diagram is deleted, or the person may not open it any more: their chat about it goes too
   * (AI-09.3). While the assistant is off it stays until they sign out here.
   */
  async forgetGoneDiagram(): Promise<void> {
    const access = await this.#ports.readAssistantAccess().catch(() => null);
    const shownProvider = access?.shownProvider ?? null;
    if (shownProvider !== null) {
      await this.#ports.forgetChat(shownProvider.accountId);
    }
  }

  /** The editor leaves the diagram. */
  close(): void {
    this.#isClosed = true;
    this.opened?.chat.close();
  }

  /** Asks whether there is an assistant for whoever is signed in. */
  async findProvider(): Promise<void> {
    // Without an answer the editor has no assistant until it is loaded again.
    const access = await this.#ports.readAssistantAccess().catch(() => null);
    const shownProvider = access?.shownProvider ?? null;
    if (this.#isClosed || this.#isOtherAccount) {
      return;
    }
    if (shownProvider !== null && this.opened?.accountId !== shownProvider.accountId) {
      this.opened?.chat.close();
      this.opened = null;
    }
    this.#shownProvider = shownProvider;
    this.#canUseOwnKey = access?.canUseOwnKey ?? false;
  }
}
