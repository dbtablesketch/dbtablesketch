// The proposals of the diagram open in the editor (PR-02): the command that opens them, the number on
// their tab, what the live connection says of them, and the panel with its state once it was loaded,
// which outlives the tab. Nothing of the panel is loaded before the tab is first shown (PR-02.5).
import { untrack } from "svelte";
import { on } from "svelte/events";

import type { LiveProposalMessage } from "@dbtablesketch/core-protocol";

import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { pollWhileVisible } from "#lib/features/discussions/discussion-polling.ts";
import type { ProposalListPage } from "#lib/server-api/proposals-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { LiveProposals } from "./live-proposals.svelte.ts";
import { OpenProposalCount } from "./open-proposal-count.svelte.ts";
import type { OpenedProposals, ProposalsSurroundings } from "./open-proposals.ts";
import { createProposalCommands, type ProposalCommandPorts } from "./proposal-commands.ts";
import { canDecide, type ProposalsEnd } from "./proposal-rights.ts";

export type EditorProposalsPorts = {
  layout: ProposalCommandPorts["layout"];
  /** The person's level on the diagram, null while the server does not have it. */
  level: () => AccessLevel | null;
  /** Whether the diagram was deleted or is out of the person's reach. */
  isAccessEnded: () => boolean;
  /** The editor's review of changes. */
  changeReview: ProposalsSurroundings["changeReview"];
  /** What applying needs of the editor (PR-04.4). */
  applyingEditor: ProposalsSurroundings["applyingEditor"];
  /** The address of a version's preview (VH-07.3). */
  versionAddress: ProposalsSurroundings["versionAddress"];
  /** Tells that a proposal was applied, unless it was this person (PR-04.3). */
  tellApplied: (message: LiveProposalMessage, ownUserId: string) => void;
  /** The first page of the open proposals, for the number before the panel is there. */
  readOpenProposals: () => Promise<ProposalListPage>;
  /** Loads the panel and who reads it. */
  open: (surroundings: ProposalsSurroundings) => Promise<OpenedProposals>;
};

export class EditorProposals {
  /** The panel and its state, null until they are loaded. */
  opened = $state.raw<OpenedProposals | null>(null);
  hasFailed = $state(false);

  /** What the live connection says of them (PR-02.2). */
  readonly live: LiveProposals;
  readonly commands: EditorCommand[];

  readonly #ports: EditorProposalsPorts;
  readonly #count = new OpenProposalCount();
  /** Whether another account signed in in this browser than the one whose diagram this is. */
  #isOtherAccount = $state(false);
  #isLoading = false;
  /** What a link asked for before the panel was there. */
  #askedText: string | null = null;
  #isReadingCount = false;
  /** Whether the number is to be read once more after what is on its way. */
  #isCountWanted = false;

  constructor(ports: EditorProposalsPorts) {
    this.#ports = ports;
    this.live = new LiveProposals({
      read: () => this.#read(),
      canRead: () => this.#canRead,
      tellApplied: ports.tellApplied,
    });
    this.commands = createProposalCommands({
      layout: ports.layout,
      isOffered: () => this.isOffered,
    });
  }

  get isOffered(): boolean {
    return this.#ports.level() !== null;
  }

  get level(): AccessLevel {
    return this.end === null ? (this.#ports.level() ?? "view") : "view";
  }

  /** Why nothing is read or decided here any more, null while it is. */
  get end(): ProposalsEnd | null {
    if (this.#isOtherAccount) {
      return "other_account";
    }
    return this.#ports.isAccessEnded() ? "access_ended" : null;
  }

  /** Whether the review that is open is a proposal's. */
  get isReviewing(): boolean {
    return this.opened !== null && this.opened.proposals.reviewedId !== null;
  }

  /** The number on the tab; none is told to somebody who may not know it any more. */
  get openCount(): number {
    return this.#canRead ? this.#count.value : 0;
  }

  get #canRead(): boolean {
    return this.isOffered && this.end === null;
  }

  /** Follows who is signed in. Whoever it is afterwards gets a panel of their own. */
  followAccount(isOtherAccount: boolean): void {
    const wasOtherAccount = this.#isOtherAccount;
    this.#isOtherAccount = isOtherAccount;
    if (isOtherAccount) {
      this.opened?.proposals.endReview();
      this.#count.takeOpen(0, []);
    } else if (wasOtherAccount) {
      // The tab loads it again when it shows, and `followDiagram` reads the number.
      this.opened = null;
    }
  }

  /**
   * Reads the number, and what the panel shows, each time the diagram was opened, when the page becomes
   * visible again, and again and again while there is no live connection. To be called while a component
   * is made; `openCount` is how often the diagram was opened, null until it is there.
   */
  followDiagram(openCount: () => number | null): void {
    const readableOpenCount = $derived(this.#canRead ? openCount() : null);
    this.#count.followTime();
    $effect(() => {
      if (readableOpenCount === null) {
        return;
      }
      untrack(() => this.live.readSoon());
      return () => this.live.stop();
    });
    $effect(() =>
      on(document, "visibilitychange", () => {
        if (document.visibilityState === "visible" && readableOpenCount !== null) {
          this.live.readSoon();
        }
      }),
    );
    $effect(() =>
      readableOpenCount === null || this.live.isFollowing
        ? undefined
        : pollWhileVisible(() => this.live.readSoon()),
    );
  }

  /** Opens the tab with the proposal that a link names (PR-02.3); an id of none is gone there. */
  showProposal(askedText: string): void {
    this.#ports.layout.showRightPanelTab("proposals");
    if (this.opened !== null) {
      this.opened.proposals.openAsked(askedText);
      return;
    }
    this.#askedText = askedText;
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
      const opened = await this.#ports.open({
        openCount: this.#count,
        canRead: () => this.#canRead,
        canDecide: () => canDecide(this),
        changeReview: this.#ports.changeReview,
        applyingEditor: this.#ports.applyingEditor,
        versionAddress: this.#ports.versionAddress,
      });
      if (this.#askedText !== null) {
        opened.proposals.openAsked(this.#askedText);
        this.#askedText = null;
      }
      // The proposal of a link was asked for just now.
      void opened.proposals.loadList();
      this.opened = opened;
    } catch {
      this.hasFailed = true;
    } finally {
      this.#isLoading = false;
    }
  }

  #read(): void {
    if (this.opened === null) {
      void this.#readCount();
    } else {
      void this.opened.proposals.load();
    }
  }

  /** One request at a time: asked for meanwhile, the number is read once more after it. */
  async #readCount(): Promise<void> {
    this.#isCountWanted = true;
    if (this.#isReadingCount) {
      return;
    }
    this.#isReadingCount = true;
    while (this.#isCountWanted && this.#canRead) {
      this.#isCountWanted = false;
      try {
        const { openCount, proposals } = await this.#ports.readOpenProposals();
        // The panel, loaded meanwhile, reads for itself.
        if (this.#canRead && this.opened === null) {
          this.#count.takeOpen(openCount, proposals);
        }
      } catch {
        // The panel says what is wrong with the server; a number has no place for it.
      }
    }
    this.#isCountWanted = false;
    this.#isReadingCount = false;
  }
}
