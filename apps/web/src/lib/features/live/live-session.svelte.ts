// A diagram on a server while it is edited live (D26): the traffic between the core, which has the
// document, and the connection, and what became of the connection (decision D5 of the live-editor
// plan). The document is never touched here: the core reads every message, and the editor follows
// from the core's events.
//
// Everything that needs the core happens in one line, one thing after the other. So a message is
// read only when the one before it was, and nothing joins before the core has stopped sending.
import type {
  Id,
  LiveAccess,
  LiveBatchMessage,
  LiveDiscussionCountMessage,
  LiveDiscussionMessage,
  LiveDiscussionReadMessage,
  LiveDrawingMessage,
  LiveDrawingRefusedMessage,
  LiveDrawingsMessage,
  LiveJoinedMessage,
  LiveNotApplied,
  LivePeopleMessage,
  LiveProposalMessage,
  LivePosition,
  LiveRefusedMessage,
  LiveReplacedChange,
  LiveServerMessage,
  LiveWaitingChange,
} from "@dbtablesketch/core-protocol";

import { SvelteMap } from "svelte/reactivity";

import type { CoreClient } from "#lib/core";
import type { KeptChanges } from "#lib/storage/recovery-drafts.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { closeCodes, deletedCloseText, type LiveConnection } from "./live-connection.ts";
import { keptNotApplied, WaitingKeptChanges } from "./kept-changes.ts";
import { ReconnectTimer, type ReconnectTimerOptions } from "./reconnect-timer.ts";
import { SentBatches } from "./sent-batches.ts";

/**
 * - `connecting`: not live yet, or loading the diagram again.
 * - `live`: changes go to the server and come from it.
 * - `offline`: the connection was lost and is tried again; changes wait.
 * - `unavailable`: the server answers but takes no live connection (RT-07.7), until the next load.
 * - `ended`: it goes on only when the person does something, which `endReason` tells.
 */
export type LiveState = "connecting" | "live" | "offline" | "unavailable" | "ended";

/**
 * - `signed_out`: the session ended.
 * - `diagram_missing`: the diagram is gone, or the person has no level on it any more.
 * - `diagram_deleted`: the server said that it was deleted.
 * - `diagram_changed`: the diagram has to be loaded again, which would drop the changes that wait
 *   (RT-04.6).
 * - `app_updated`: the server has another version of the app, so the page has to be loaded again.
 */
export type LiveEndReason =
  "signed_out" | "diagram_missing" | "diagram_deleted" | "diagram_changed" | "app_updated";

/** The diagram as the server answered it, not opened yet. */
export type LoadedDiagram = {
  revision: number;
  access: LiveAccess;
  /** Opens it in the core, in place of the document there. The core is asked before this returns. */
  open: () => Promise<void>;
};

/** What came of a message that the core read. */
export type LiveReceived = {
  message: LiveBatchMessage | LiveRefusedMessage;
  /** The own changes that are gone from the document. */
  notApplied: LiveNotApplied[];
  /** Whether it is the confirmation of an own change. */
  isOwn: boolean;
  /** The undo step that a batch became which the server made for this tab (`live.expect_own`). */
  ownStep?: number;
  /** What the change took the place of, whoever it was of. */
  replaced: LiveReplacedChange[];
};

export type LiveSessionOptions = {
  diagramId: string;
  core: Pick<CoreClient, "request" | "on">;
  connection: LiveConnection;
  /** Loads the diagram (`GET`); fails with a StorageError. */
  loadDiagram: () => Promise<LoadedDiagram>;
  /** Asks the server what the person may do with the diagram; fails with a StorageError. */
  readLevel: () => Promise<unknown>;
  /** What was typed and is not in the core yet, which only the editor knows. */
  typing?: { whenSettled: () => Promise<void>; isSettled: () => boolean };
  /** The version of the app in the browser. */
  appVersion: string;
  /** Why a change that is too large for the server is not applied, one sentence for people. */
  changeTooLargeText: string;
  /** Called for each batch and refusal just before the core reads it, which waits for the answer. */
  beforeReceiving?: (message: LiveBatchMessage | LiveRefusedMessage) => Promise<void>;
  /** Called for each batch and refusal, once the document has it. */
  onReceived?: (received: LiveReceived) => void;
  /**
   * Called when the server says what the person may do: another level than before, or the same again
   * when who else can look at the diagram is new.
   */
  onAccess?: (access: LiveAccess) => void;
  /**
   * Called when the server says who is here, and with null when the connection is gone (RT-02). It
   * needs nothing of the document, so it does not wait for the core.
   */
  onPeople?: (message: LiveJoinedMessage | LivePeopleMessage | null) => void;
  /**
   * Called when the server says what the others draw while presenting, or that it did not take what the
   * person drew (RT-09). It does not wait for the core either.
   */
  onDrawings?: (message: LiveDrawingsMessage | LiveDrawingRefusedMessage) => void;
  /**
   * Called when the server says what happened in the discussions, or up to where with `joined`, and
   * with null when the connection is gone (RT-03). It does not wait for the core either.
   */
  onDiscussions?: (
    message:
      | LiveJoinedMessage
      | LiveDiscussionMessage
      | LiveDiscussionCountMessage
      | LiveDiscussionReadMessage
      | null,
  ) => void;
  /**
   * Called when the server says what happened to a proposal, with `joined`, since what was told before
   * is not told again, and with null when the connection is gone (PR-02.2). It does not wait for the
   * core either.
   */
  onProposals?: (message: LiveJoinedMessage | LiveProposalMessage | null) => void;
  /**
   * What became of the changes of an earlier page (`keep`): the server has not got them all and the
   * person has to say what is to happen, it answered each of them, or they are too old to be sent.
   */
  onKept?: (outcome: KeptOutcome) => void;
  /** Called when `state` or what waits is something else than before. */
  onChanged?: () => void;
  timer?: Omit<ReconnectTimerOptions, "connect">;
};

export type KeptOutcome = "found" | "settled" | "too_old";

/** The server's own codes, which no proxy or lost network gives. */
const serverCodes: ReadonlySet<number> = new Set(Object.values(closeCodes));

/** How many tries in a row without joining mean that there is no live connection (RT-07.7). */
export const mostRefusedTries = 3;

/** Whether somebody with this level may change the diagram. */
export function canChange(access: LiveAccess): boolean {
  return access === "edit" || access === "admin";
}

/** How often the core is stopped again since somebody typed meanwhile. */
const mostTypingWaits = 10;

const cannotBeLive = "The core cannot make the diagram live";

export class LiveSession {
  state = $state<LiveState>("connecting");
  /** Why it ended, while `state` is `ended`. */
  endReason = $state<LiveEndReason | null>(null);
  /** What the person may do, as the server said last. */
  access = $state<LiveAccess | null>(null);
  /** The own changes that the server has not confirmed. */
  waitingCount = $state(0);
  /** Whether typed code stays here, since it has errors or the server refused it. */
  hasUnsentCode = $state(false);
  /**
   * Whether what waits is kept from the server, since the person may not change the diagram any more
   * (RT-04.3). It stays in the document, and is sent once they may again.
   */
  isHeld = $state(false);
  /** The person's id, as the server named it when the connection joined; null before. */
  userId = $state<Id | null>(null);
  /** This connection, as its batches name it; null until it has joined. */
  connectionId = $state<Id | null>(null);

  readonly #options: LiveSessionOptions;
  readonly #core: Pick<CoreClient, "request" | "on">;
  readonly #connection: LiveConnection;
  readonly #reconnecting: ReconnectTimer;
  readonly #stopListening: (() => void)[];
  /** The names of the people whose changes came in, by their id (D3 of the plan). */
  readonly #names = new SvelteMap<Id, string>();
  /** The person's own id, as their first confirmed change has it. */
  #ownUserId: Id | null = null;
  /** The last revision the core has. */
  #revision = 0;
  /** What still has to be done with the core, in order. */
  #work: Promise<void> = Promise.resolve();
  /** Which connection counts: each one has the next number, and so has the time after it. */
  #connectionNumber = 0;
  /** Whether the core's batches go to the connection. */
  #isSending = false;
  /** Whether the server has let the connection join, so it may hear where the person is. */
  #hasJoined = false;
  readonly #sentBatches = new SentBatches();
  /** Whose change kept code from its place, for the batches that the core sends once more. */
  readonly #refusalCauses = new SvelteMap<Id, Record<string, unknown>>();
  #refusedTries = 0;
  /** Whether the diagram has to be loaded before the next connection. */
  #isLoadNeeded = true;
  /** The person chose to load the diagram again without the changes that wait. */
  #isDroppingWaiting = false;
  #isClosed = false;
  /** The changes of an earlier page; null without any. */
  #kept = $state.raw<WaitingKeptChanges | null>(null);
  /** How many of them are to be sent and have no answer. */
  keptWaitingCount = $state(0);
  #isKeptOffered = false;

  constructor(options: LiveSessionOptions) {
    this.#options = options;
    this.#core = options.core;
    this.#connection = options.connection;
    this.#reconnecting = new ReconnectTimer({
      ...options.timer,
      connect: () => this.#connect(),
    });
    this.#stopListening = [
      options.core.on("live.send", ({ message }) => {
        // Not sent now, it goes on waiting in the core, which sends it again after joining.
        if (this.#isSending) {
          this.#sentBatches.sent(message.batch_id, options.connection.send(message));
        }
      }),
      options.core.on("live.waiting", ({ count, has_unsent_code }) => {
        this.waitingCount = count;
        this.hasUnsentCode = has_unsent_code;
        options.onChanged?.();
      }),
    ];
  }

  /** The last revision of the server's that the document has. */
  get revision(): number {
    return this.#revision;
  }

  /** The changes of an earlier page that the server has not answered. */
  get keptChanges(): readonly LiveWaitingChange[] {
    return this.#kept?.changes ?? [];
  }

  /** Takes the changes of an earlier page along. Call it before the session starts. */
  keep(kept: KeptChanges): void {
    this.#kept = new WaitingKeptChanges(kept);
    this.#countKept();
  }

  /** The person wants the kept changes in the diagram: they are sent as soon as that can be. */
  sendKept(): void {
    if (this.#kept !== null) {
      this.#kept.isWanted = true;
      this.#countKept();
      this.#sendKept();
    }
  }

  /** Forgets the kept changes. */
  dropKept(): void {
    this.#kept = null;
    this.#countKept();
  }

  /** Whether something of the person's is only here. */
  get hasWaitingChanges(): boolean {
    return this.waitingCount > 0 || this.hasUnsentCode;
  }

  /** The person's own id; null before a change of theirs was confirmed, so nobody can have met it. */
  get ownUserId(): Id | null {
    return this.#ownUserId;
  }

  /**
   * The name of somebody whose change came in; null for a deleted account and for somebody who has
   * made no change since the diagram was opened.
   */
  nameOf(userId: Id | null): string | null {
    return userId === null ? null : (this.#names.get(userId) ?? null);
  }

  /**
   * Loads and opens the diagram, and connects when the open diagram may be live. Fails when the diagram
   * cannot be loaded.
   */
  async start(mayBeLive: () => boolean = () => true): Promise<void> {
    const loaded = await this.#options.loadDiagram();
    if (this.#isClosed) {
      return;
    }
    await this.#openDiagram(loaded);
    if (mayBeLive()) {
      this.#connect();
    }
  }

  /**
   * Connects with the document that is open, which is what the server has at `revision`. The core
   * is asked before this returns, so a change made from here on waits.
   */
  startWithOpen(opened: Pick<LoadedDiagram, "revision" | "access">): void {
    const isWaitingStarted = this.#startWaiting(opened);
    this.#isLoadNeeded = false;
    this.#inOrder(async () => {
      if (!(await isWaitingStarted)) {
        throw new Error(cannotBeLive);
      }
    });
    this.#connect();
  }

  /** Connects again after the session ended, such as when the person has signed in. */
  connectAgain(): void {
    if (this.state !== "ended" || this.#isClosed) {
      return;
    }
    this.endReason = null;
    this.#become("connecting");
    this.#connect();
  }

  /** Loads the diagram again and drops the changes that wait (Reload in RT-04.6). */
  loadAgain(): void {
    if (this.state !== "ended") {
      return;
    }
    this.#isLoadNeeded = true;
    this.#isDroppingWaiting = true;
    this.connectAgain();
  }

  /** The editor closes the diagram. */
  close(): void {
    this.#isClosed = true;
    this.#leaveConnection();
    this.#reconnecting.stop();
    for (const stopListening of this.#stopListening) {
      stopListening();
    }
  }

  /** Tells the others where the person is (RT-02). Without a connection that has joined it is dropped. */
  sendPosition(position: LivePosition): void {
    if (this.#hasJoined) {
      this.#connection.send({ type: "presence", ...position });
    }
  }

  /**
   * Tells the others what the person draws (RT-09). False when it was not sent: without a connection
   * that has joined, and while the network has not taken what was sent before.
   */
  sendDrawing(drawn: Omit<LiveDrawingMessage, "type">): boolean {
    if (!this.#hasJoined || this.#connection.isBehind) {
      return false;
    }
    this.#connection.send({ type: "drawing", ...drawn });
    return true;
  }

  /** Does something with the core after everything before it. */
  #inOrder(task: () => Promise<void>): void {
    this.#work = this.#work
      .then(() => (this.#isClosed ? undefined : task()))
      .catch(() => {
        // The core does not answer any more. Saving whole documents is left, which tells why.
        if (!this.#isClosed) {
          this.#leaveConnection();
          this.#become("unavailable");
        }
      });
  }

  /** Nothing goes to the connection any more, and nothing that comes from it counts. */
  #leaveConnection(): void {
    this.#connectionNumber += 1;
    this.#isSending = false;
    this.connectionId = null;
    if (this.#hasJoined) {
      this.#hasJoined = false;
      this.#options.onPeople?.(null);
      this.#options.onDiscussions?.(null);
      this.#options.onProposals?.(null);
    }
    this.#connection.close();
    this.#reconnecting.cancel();
  }

  #become(state: LiveState): void {
    if (this.state !== state) {
      this.state = state;
      this.#options.onChanged?.();
    }
  }

  #end(reason: LiveEndReason): void {
    this.#reconnecting.cancel();
    this.endReason = reason;
    this.#become("ended");
  }

  /** Loads the diagram when that is needed and opens a connection, in place of any before. */
  #connect(): void {
    this.#inOrder(async () => {
      if (this.state === "ended" || this.state === "unavailable") {
        return;
      }
      this.#leaveConnection();
      if (this.#isLoadNeeded && !(await this.#loadAgain())) {
        return;
      }
      if (!this.#isClosed) {
        this.#openConnection();
      }
    });
  }

  #openConnection(): void {
    const number = this.#connectionNumber;
    const isCurrent = () => number === this.#connectionNumber;
    let hasJoined = false;
    this.#connection.open(this.#options.diagramId, {
      opened: () => {
        if (!isCurrent()) {
          return;
        }
        this.#connection.send({
          type: "join",
          revision: this.#kept?.joinRevision(this.#revision) ?? this.#revision,
          app_version: this.#options.appVersion,
        });
      },
      received: (message) => {
        if (!isCurrent()) {
          return;
        }
        if (message.type === "joined") {
          hasJoined = true;
          this.#hasJoined = true;
          this.#refusedTries = 0;
          this.#options.onPeople?.(message);
          this.#options.onDiscussions?.(message);
          this.#options.onProposals?.(message);
        }
        if (message.type === "presence") {
          if (hasJoined) {
            this.#options.onPeople?.(message);
          }
          return;
        }
        if (message.type === "drawings" || message.type === "drawing_refused") {
          if (hasJoined) {
            this.#options.onDrawings?.(message);
          }
          return;
        }
        if (
          message.type === "discussion" ||
          message.type === "discussion_count" ||
          message.type === "discussion_read"
        ) {
          if (hasJoined) {
            this.#options.onDiscussions?.(message);
          }
          return;
        }
        if (message.type === "proposal") {
          if (hasJoined) {
            this.#options.onProposals?.(message);
          }
          return;
        }
        const isOwnConfirmed = this.#noteAnswer(message);
        this.#inOrder(async () => {
          // What a connection said before it was lost comes again after joining.
          if (isCurrent()) {
            await this.#receive(message, isCurrent);
          }
        });
        if (isOwnConfirmed) {
          this.#reconnecting.worked();
        }
      },
      closed: (code, text) => {
        if (isCurrent()) {
          this.#connectionEnded(code, text, hasJoined || serverCodes.has(code));
        }
      },
    });
  }

  /** Forgets a batch that has its answer. Tells whether the server took one of this connection's. */
  #noteAnswer(message: LiveServerMessage): boolean {
    if (message.type !== "batch" && message.type !== "refused") {
      return false;
    }
    return this.#sentBatches.answered(message.batch_id) && message.type === "batch";
  }

  async #receive(message: LiveServerMessage, isCurrent: () => boolean): Promise<void> {
    switch (message.type) {
      case "joined": {
        const isNews = message.access !== this.access;
        this.connectionId = message.connection_id;
        this.userId = message.user_id;
        if (!(await this.#followAccess(message.access, isCurrent))) {
          return;
        }
        if (this.#kept !== null && this.#kept.userId !== message.user_id) {
          // They stay in the browser for the account that made them.
          this.dropKept();
        }
        this.#kept?.joined(this.#revision, message.revision);
        this.#become("live");
        this.#followKept();
        if (this.waitingCount === 0 || this.isHeld) {
          this.#reconnecting.worked();
        }
        if (isNews) {
          this.#options.onAccess?.(message.access);
        }
        return;
      }
      case "batch":
      case "refused": {
        if (message.type === "refused" && message.code === "forbidden") {
          // Not a fault of the change, so it stays. The server says next what the person may do now.
          await this.#hold();
          return;
        }
        if (message.type === "refused" && this.#keptRefused(message)) {
          return;
        }
        const answer = message.type === "refused" ? this.#withCause(message) : message;
        if (message.type === "batch") {
          this.#refusalCauses.delete(message.batch_id);
          this.#kept?.answered(message.batch_id);
          this.#kept?.received(message.revision);
          if (message.revision <= this.#revision) {
            // The document has it: the answer to one sent twice, or one that was asked for `#kept`.
            this.#followKept();
            return;
          }
        }
        await this.#options.beforeReceiving?.(answer);
        const received = await this.#tryCore(() =>
          this.#core.request("live.receive", { message: answer }),
        );
        if (received === null) {
          if (isCurrent()) {
            await this.#loadIsNeeded();
          }
          return;
        }
        this.#revision = received.revision;
        if (message.type === "batch" && message.user_id !== null && message.user_name !== null) {
          this.#names.set(message.user_id, message.user_name);
        }
        const isOwn = received.is_own === true;
        if (isOwn && message.type === "batch") {
          this.#ownUserId = message.user_id;
        }
        this.#options.onReceived?.({
          message: answer,
          notApplied: received.not_applied,
          isOwn,
          ownStep: received.own_step,
          replaced: received.replaced ?? [],
        });
        this.#followKept();
        return;
      }
      case "access":
        if (await this.#followAccess(message.access, isCurrent)) {
          this.#options.onAccess?.(message.access);
        }
        return;
      case "reload_needed":
        if (message.app_version === undefined) {
          if (this.connectionId === null && this.#kept !== null && !this.#kept.isChecked) {
            // Nobody can say any more what these would change. The document itself may be as new as ever.
            this.dropKept();
            this.#options.onKept?.("too_old");
            this.#leaveConnection();
            this.#reconnecting.connectSoon();
            return;
          }
          await this.#loadIsNeeded();
          return;
        }
        // Joining again, or loading only the diagram, would get the same answer for ever.
        this.#leaveConnection();
        this.#end("app_updated");
        await this.#core.request("live.stop", {});
        return;
      default:
      // Messages of later versions, and those that are not the core's.
    }
  }

  /**
   * Lets the core send, or not, as the person's level says. False when the connection does not count
   * any more, or the core cannot follow it.
   */
  async #followAccess(access: LiveAccess, isCurrent: () => boolean): Promise<boolean> {
    this.access = access;
    if (!canChange(access) && this.hasWaitingChanges) {
      await this.#hold();
      return isCurrent();
    }
    const wasHeld = this.isHeld;
    // The batches that wait are sent while the core answers.
    this.isHeld = false;
    this.#isSending = true;
    const isStarted = await this.#tryCore(() =>
      this.#core.request("live.start", { revision: this.#revision, access }),
    );
    if (!isCurrent()) {
      return false;
    }
    if (isStarted === null) {
      await this.#loadIsNeeded();
      return false;
    }
    if (wasHeld) {
      this.#options.onChanged?.();
    }
    if (this.state === "live") {
      this.#followKept();
    }
    return true;
  }

  /** Does what is due with the kept changes, once the server said which it has. */
  #followKept(): void {
    const kept = this.#kept;
    this.#countKept();
    if (kept === null || !kept.isChecked) {
      return;
    }
    if (kept.changes.length === 0) {
      this.dropKept();
      this.#options.onKept?.("settled");
    } else if (kept.isWanted) {
      this.#sendKept();
    } else if (!this.#isKeptOffered && this.access !== null && canChange(this.access)) {
      this.#isKeptOffered = true;
      this.#options.onKept?.("found");
    }
  }

  /** Sends what was not sent over this connection. Sent twice, the server takes it once. */
  #sendKept(): void {
    const mayBeSent =
      this.state === "live" && !this.isHeld && this.access !== null && canChange(this.access);
    if (this.#kept === null || !this.#kept.isChecked || !mayBeSent) {
      return;
    }
    for (const { message } of this.#kept.changes) {
      if (!this.#sentBatches.isOnItsWay(message.batch_id)) {
        this.#sentBatches.sent(message.batch_id, this.#connection.send(message));
      }
    }
  }

  /**
   * Code whose place could not be told is sent again behind the changes of others, and when it is
   * refused then, the server finds an error and nobody to name. The first refusal had said who.
   */
  #withCause(message: LiveRefusedMessage): LiveRefusedMessage {
    const { batch_id: batchId, code, details } = message;
    if (details?.can_be_sent_again === true) {
      if (details.object !== undefined) {
        const { object, user_id } = details;
        this.#refusalCauses.set(batchId, { object, user_id });
      }
      return message;
    }
    const cause = this.#refusalCauses.get(batchId);
    this.#refusalCauses.delete(batchId);
    return cause === undefined || code !== "code_conflict" || details?.object !== undefined
      ? message
      : { ...message, details: { ...details, ...cause } };
  }

  /** Tells of a kept change that the server refused. False when it is none. */
  #keptRefused(message: LiveRefusedMessage): boolean {
    const change = this.#kept?.find(message.batch_id);
    if (change === undefined) {
      return false;
    }
    this.#kept?.answered(message.batch_id);
    this.#countKept();
    const notApplied = [keptNotApplied(change, message)];
    this.#options.onReceived?.({ message, notApplied, isOwn: false, replaced: [] });
    this.#followKept();
    return true;
  }

  #countKept(): void {
    const kept = this.#kept;
    const count = kept?.isWanted ? kept.changes.length : 0;
    if (count !== this.keptWaitingCount) {
      this.keptWaitingCount = count;
      this.#options.onChanged?.();
    }
  }

  /** Keeps what waits here. The changes of others still come in below it. */
  async #hold(): Promise<void> {
    this.#isSending = false;
    this.isHeld = true;
    this.#options.onChanged?.();
    await this.#core.request("live.stop", {});
  }

  /** The core's answer, or null when it cannot follow the server any more. */
  async #tryCore<Answer>(request: () => Promise<Answer>): Promise<Answer | null> {
    try {
      return await request();
    } catch {
      return null;
    }
  }

  /** The document is not the server's any more: it is loaded again, unless that drops something. */
  async #loadIsNeeded(): Promise<void> {
    this.#leaveConnection();
    this.#isLoadNeeded = true;
    this.#kept?.askAgain();
    this.#become("connecting");
    await this.#core.request("live.stop", {});
    if (this.hasWaitingChanges) {
      this.#end("diagram_changed");
      return;
    }
    this.#reconnecting.connectSoon();
  }

  /** Loads the diagram in place of the one that is open; false when that is not to be, or not yet. */
  async #loadAgain(): Promise<boolean> {
    let loaded: LoadedDiagram;
    try {
      loaded = await this.#options.loadDiagram();
    } catch (error) {
      this.#noConnection(error);
      return false;
    }
    if (this.#isClosed) {
      return false;
    }
    // Somebody may have gone on editing while it was loaded.
    const isAllHere = await this.#takeTyped();
    if (this.#isClosed) {
      return false;
    }
    if ((this.hasWaitingChanges || !isAllHere) && !this.#isDroppingWaiting) {
      this.#end("diagram_changed");
      return false;
    }
    await this.#openDiagram(loaded);
    return true;
  }

  /**
   * Stops the core once it has everything that was typed, so what waits is counted. False when
   * somebody typed on all the time.
   */
  async #takeTyped(): Promise<boolean> {
    const { typing } = this.#options;
    for (let attempt = 0; attempt < mostTypingWaits; attempt += 1) {
      await typing?.whenSettled();
      // The core tells of every change that is on its way to it before it answers this.
      await this.#core.request("live.stop", {});
      if (typing?.isSettled() ?? true) {
        return true;
      }
    }
    return false;
  }

  /**
   * Opens a diagram as the server's. Its changes wait from now on, until it has joined. The core is
   * asked for all of it before anything is waited for, so a change made from here on is one of the
   * new document, and none comes between its opening and the start of the waiting.
   */
  async #openDiagram(loaded: LoadedDiagram): Promise<void> {
    const opening = loaded.open();
    const isWaitingStarted = this.#startWaiting(loaded);
    // The core tells only what changes, and a new document begins with nothing.
    this.waitingCount = 0;
    this.hasUnsentCode = false;
    this.isHeld = false;
    this.#sentBatches.forget();
    this.#refusalCauses.clear();
    await opening;
    if (!(await isWaitingStarted)) {
      throw new Error(cannotBeLive);
    }
    this.#isLoadNeeded = false;
    this.#isDroppingWaiting = false;
  }

  /** Makes the core's document the server's, whose changes wait; false when it cannot. */
  #startWaiting({
    revision,
    access,
  }: Pick<LoadedDiagram, "revision" | "access">): Promise<boolean> {
    this.#revision = revision;
    this.access = access;
    return Promise.all([
      this.#core.request("live.start", { revision, access }),
      this.#core.request("live.stop", {}),
    ]).then(
      () => true,
      () => false,
    );
  }

  /** `wasTaken` says that the server itself had the connection. */
  #connectionEnded(code: number, text: string, wasTaken: boolean): void {
    const batchTooLong = this.#sentBatches.connectionEnded(code);
    this.#leaveConnection();
    switch (code) {
      case closeCodes.signedOut:
        this.#end("signed_out");
        break;
      case closeCodes.diagramMissing:
        this.#end(text === deletedCloseText ? "diagram_deleted" : "diagram_missing");
        break;
      case closeCodes.unreadableMessage:
        // The same messages would close the next connection too.
        this.#become("unavailable");
        break;
      default:
        if (wasTaken) {
          this.#become("offline");
        }
    }
    this.#inOrder(async () => {
      await this.#core.request("live.stop", {});
      if (this.state === "ended" || this.state === "unavailable") {
        return;
      }
      if (wasTaken) {
        if (batchTooLong !== null) {
          await this.#giveUp(batchTooLong);
        }
        this.#reconnecting.connectLater();
        return;
      }
      await this.#askWhyRefused();
    });
  }

  /**
   * Takes out a batch that is too long for the server, as one that the server refused. When the
   * server took it after all, it comes back as the batches of others do.
   */
  async #giveUp(batchId: Id): Promise<void> {
    const message: LiveRefusedMessage = {
      type: "refused",
      batch_id: batchId,
      code: "diagram_too_large",
      message: this.#options.changeTooLargeText,
    };
    if (this.#keptRefused(message)) {
      return;
    }
    const received = await this.#core.request("live.receive", { message });
    const notApplied = received.not_applied;
    this.#options.onReceived?.({ message, notApplied, isOwn: false, replaced: [] });
  }

  /**
   * A browser does not say why a connection was not opened, so the API is asked. When that answers, the
   * fault is between the two.
   */
  async #askWhyRefused(): Promise<void> {
    try {
      await this.#options.readLevel();
    } catch (error) {
      this.#noConnection(error);
      return;
    }
    if (this.#isClosed) {
      return;
    }
    this.#refusedTries += 1;
    if (this.#refusedTries >= mostRefusedTries) {
      this.#become("unavailable");
      return;
    }
    this.#reconnecting.connectLater();
  }

  /** What a failed request to the API means for the connection. */
  #noConnection(error: unknown): void {
    if (this.#isClosed) {
      return;
    }
    const { problem, serverCode } =
      error instanceof StorageError ? error : { problem: "failed", serverCode: null };
    if (problem === "not_found") {
      this.#end("diagram_missing");
    } else if (serverCode === "unauthenticated") {
      this.#end("signed_out");
    } else {
      this.#refusedTries = 0;
      this.#become("offline");
      this.#reconnecting.connectLater();
    }
  }
}
