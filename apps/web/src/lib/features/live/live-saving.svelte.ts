// Saving a diagram of a server as it is changed (RT-07.1): one LiveSession for the diagram that is
// open, the revision it leaves for whoever saves or tags it, and what waits for its confirmations.
import type {
  EventPayload,
  Id,
  LiveBatchMessage,
  LiveDrawingMessage,
  LivePosition,
  LiveRefusedMessage,
  LiveUnsentCode,
  Operation,
} from "@dbtablesketch/core-protocol";

import { SvelteMap } from "svelte/reactivity";

import { liveMessages } from "#lib/i18n/live-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type {
  KeptChanges,
  KeptInDraft,
  RecoveryDraft,
  RecoveryDrafts,
} from "#lib/storage/recovery-drafts.ts";
import type { ServerStorage } from "#lib/storage/server-storage.ts";

import { showConflictNotice, type Conflict } from "./conflict-notice.ts";
import { conflictsOf, personName, restoredVersionOf } from "./conflict-sentences.ts";
import { editorOpenObjects, type EditorStates } from "./editor-open-objects.ts";
import { keptDraftId, keptDraftsStart } from "./kept-changes.ts";
import {
  LiveAccessFollower,
  readSignedInUserId,
  type LiveAccessPorts,
} from "./live-access-follower.svelte.ts";
import type { LiveConnection } from "./live-connection.ts";
import type { LiveSavingEvents, LiveSavingPort } from "./live-saving-port.ts";
import {
  canChange,
  LiveSession,
  type KeptOutcome,
  type LiveEndReason,
  type LiveReceived,
  type LiveSessionOptions,
} from "./live-session.svelte.ts";
import { showLockNotice } from "./lock-notice.ts";
import {
  isLockCode,
  lockReason,
  lockSetBy,
  typedTextOf,
  type BeforeLock,
  type LockedOutDocument,
} from "./locked-out-changes.ts";
import { PictureTurn, type PictureMoment } from "./picture-turn.ts";
import { RemovedObjects } from "./removed-objects.ts";
import { showUnavailableNotice } from "./unavailable-notice.ts";
import { WebSocketConnection } from "./web-socket-connection.ts";

export type LiveSavingOptions = {
  session: Pick<
    CoreSession,
    "liveCore" | "whenEditsSettle" | "isOwnChangePending" | "isReadOnly" | "serialize"
  >;
  storage: Pick<
    ServerStorage,
    "load" | "revisionOf" | "levelOf" | "setLevel" | "readLevel" | "followLive" | "setLive"
  >;
  /** Where the changes of an earlier page are kept in this browser. */
  drafts: Pick<RecoveryDrafts, "read" | "idsBeginningWith">;
  /** The version of the app in the browser. */
  appVersion: string;
  /** The open document became live, so an editor that shows its code reads it again. */
  onAdopted?: () => void;
  /** The editor's states, for the notice that somebody else deleted what is open (RT-01.8). */
  editor?: EditorStates;
  /** What the editor does when the person's level changes or their session ends (RT-04.3, RT-04.4). */
  access?: LiveAccessPorts;
  /** Hears who else is here (RT-02). */
  onPeople?: LiveSessionOptions["onPeople"];
  /** Hears what the others draw while presenting (RT-09). */
  onDrawings?: LiveSessionOptions["onDrawings"];
  /** Hears what happens in the discussions (RT-03). */
  onDiscussions?: LiveSessionOptions["onDiscussions"];
  /** Hears what happens to the diagram's proposals (PR-02.2). */
  onProposals?: LiveSessionOptions["onProposals"];
  /** Hears of each change that the document has now, whether it is of this tab (RT-02.4). */
  onBatch?: (message: LiveBatchMessage, isOwn: boolean) => void;
  /** Leaves the field that the person types in, so that its text is a change like any other. */
  leaveTypedField?: () => void;
  /** Replaced in tests. */
  showLock?: (person: string, isLocked: boolean) => void;
  showConflicts?: (conflicts: readonly Conflict[]) => void;
  showUnavailable?: () => void;
  connection?: LiveConnection;
  timer?: LiveSessionOptions["timer"];
};

/** How often the document is written before a lock, when somebody changes it all the time. */
const mostTimesWritten = 3;

export class LiveSaving implements LiveSavingPort {
  readonly #options: LiveSavingOptions;
  readonly #events: LiveSavingEvents;
  readonly #connection: LiveConnection;
  readonly #removedObjects: RemovedObjects | null;
  readonly #access: LiveAccessFollower | null;
  /** The live diagram; null before there is one, and after it was left. */
  #live = $state.raw<LiveSession | null>(null);
  #diagramId = "";
  /** Whether the diagram is saved whole, since there is no connection to be had. */
  #isGivenUp = false;
  /** Whether that was told since the diagram was live last, so that loading it again says it no more. */
  #isUnavailableTold = false;
  #pictures: PictureTurn;
  /** Why the connection ended, as it was told last. */
  #toldEndReason: LiveEndReason | null = null;
  /** Whether changes waited since the server last had all of them. */
  #hadWaiting = false;
  /** Those who wait until the server has every change, or cannot have them. */
  #waiters: (() => void)[] = [];
  /** The draft of an earlier page whose changes the server has not answered. */
  #keptDraft: RecoveryDraft | null = null;
  /** Whether the person wants what is in it, or never left. */
  #isKeptWanted = false;
  /** Whether its changes are too old to be sent, so its document has to be opened. */
  #isKeptTooOld = false;
  /** Typed code of an earlier page that is to go back into the code editor; null without any. */
  keptCode = $state.raw<LiveUnsentCode | null>(null);
  /**
   * What became of changes since the editor came back with some that waited, until all are answered
   * (RT-04.5); null while nothing is collected.
   */
  #collected: { conflicts: Conflict[]; isAnyRefused: boolean } | null = null;
  #wasSending = false;
  /** Who is told that a change the server makes for this tab is here, by the id of its batch. */
  readonly #expected = new SvelteMap<Id, (undoStep: number) => void>();
  /** What the list of refused changes says; empty while it is closed. */
  refusedChanges = $state.raw<readonly Conflict[]>([]);
  /** What Save as a copy in that list makes copies of; empty when no lock was the reason (DM-12.6). */
  lockedOut = $state.raw<readonly LockedOutDocument[]>([]);
  /** From the first sign of somebody else's lock until the diagram is unlocked; else null. */
  #beforeLock: BeforeLock | null = null;
  /** Who locked the diagram while it was open here; null when nobody else did. */
  #lockedBy: string | null = null;

  constructor(options: LiveSavingOptions, events: LiveSavingEvents) {
    this.#options = options;
    this.#events = events;
    this.#connection = options.connection ?? new WebSocketConnection();
    this.#removedObjects = options.editor
      ? new RemovedObjects(editorOpenObjects(options.editor))
      : null;
    this.#access = options.access ? new LiveAccessFollower(options.access) : null;
    this.#pictures = this.#newPictureTurn();
  }

  #newPictureTurn(): PictureTurn {
    return new PictureTurn({
      send: () => this.#events.picturesDue(),
      moment: () => this.#pictureMoment(),
      setTimer: this.#options.timer?.setTimer,
      clearTimer: this.#options.timer?.clearTimer,
    });
  }

  #pictureMoment(): PictureMoment {
    const live = this.#live;
    if (
      live === null ||
      live.state === "ended" ||
      live.access === null ||
      !canChange(live.access)
    ) {
      return "never";
    }
    return live.state === "live" || live.state === "unavailable" ? "now" : "later";
  }

  /** Whether the thumbnail and the share image wait for their time. */
  get hasPicturesToSend(): boolean {
    return this.#pictures.isWaiting;
  }

  /** The person leaves the editor, so what waits of them is sent now. */
  finishPictures(): void {
    this.#pictures.finish();
  }

  /** The core changed the document; called before the editor's state follows the change. */
  noteChange(change: Pick<EventPayload<"changed">, "removed">): void {
    if (this.#live !== null) {
      this.#removedObjects?.note(change);
    }
  }

  /** The name of somebody whose change came in; null when nobody knows it. */
  nameOf(userId: string): string | null {
    return this.#live?.nameOf(userId) ?? null;
  }

  /** Tells the others where the person is (RT-02). */
  sendPosition(position: LivePosition): void {
    this.#live?.sendPosition(position);
  }

  /** Tells the others what the person draws (RT-09). False when it was not sent. */
  sendDrawing(drawn: Omit<LiveDrawingMessage, "type">): boolean {
    return this.#live?.sendDrawing(drawn) ?? false;
  }

  get isInUse(): boolean {
    return this.#live !== null && this.#live.state !== "unavailable";
  }

  /**
   * The server's revision that the open document is, or null while it has changes that the server has
   * not confirmed. Only for a diagram that is live (`isInUse`).
   */
  get documentRevision(): number | null {
    const live = this.#live;
    return live !== null && live.waitingCount === 0 ? live.revision : null;
  }

  get isSending(): boolean {
    const live = this.#live;
    return live !== null && !live.isHeld && (live.state === "live" || live.state === "connecting");
  }

  get isSignedOut(): boolean {
    return this.signedOut !== null;
  }

  /** Whether the person was signed out, or another account signed in since; null while neither. */
  get signedOut() {
    return this.#access?.signedOut ?? null;
  }

  get isOffline(): boolean {
    return this.#live?.state === "offline";
  }

  get isAppUpdated(): boolean {
    return this.#live?.state === "ended" && this.#live.endReason === "app_updated";
  }

  get waitingCount(): number {
    return (this.#live?.waitingCount ?? 0) + (this.#live?.keptWaitingCount ?? 0);
  }

  get hasUnsentCode(): boolean {
    return this.isInUse && (this.#live?.hasUnsentCode ?? false);
  }

  get isSendingKept(): boolean {
    return (this.#live?.keptWaitingCount ?? 0) > 0;
  }

  closeRefusedChanges(): void {
    this.refusedChanges = [];
    this.lockedOut = [];
  }

  /**
   * The core refused a change of the person's own since the diagram is locked. It came after the lock and
   * before the editor showed that, so it is in the list as those that waited are.
   */
  noteLockedOut(label: string, operations: Operation[]): void {
    const text = liveMessages.conflicts.notApplied(
      liveMessages.conflicts.step(label),
      lockReason(this.#lockedBy),
    );
    this.#keepForCopy(this.#beforeLock?.bytes ?? null, { label, operations });
    const told = this.#collected?.conflicts ?? this.refusedChanges;
    // A field that sends while it is moved is refused again and again.
    if (told.at(-1)?.text !== text) {
      this.#tellInList([{ text, lostText: null }]);
    }
  }

  /** Adds to the list, or to what it will say once everything that waited has its answer. */
  #tellInList(conflicts: readonly Conflict[]): void {
    if (this.#collected !== null) {
      this.#collected.conflicts.push(...conflicts);
      this.#collected.isAnyRefused = true;
    } else {
      this.refusedChanges = [...this.refusedChanges, ...conflicts];
    }
  }

  /** Keeps a document, once, with a change that came after it. */
  #keepForCopy(
    bytes: ArrayBuffer | null,
    lateChange?: LockedOutDocument["lateChanges"][number],
  ): void {
    const known = this.lockedOut.find((document) => document.bytes === bytes);
    const lateChanges = [
      ...(known?.lateChanges ?? []),
      ...(lateChange === undefined ? [] : [lateChange]),
    ];
    const others = this.lockedOut.filter((document) => document !== known);
    this.lockedOut = [...others, { bytes, lateChanges }];
  }

  async open(diagramId: string, keptDraft?: RecoveryDraft | null): Promise<void> {
    const live = this.#begin(diagramId);
    const draft = keptDraft === undefined ? await this.#findKeptDraft(diagramId) : keptDraft;
    if (this.#live === live && draft?.kept !== undefined) {
      this.#keptDraft = draft;
      this.#isKeptWanted = draft.kept.isSentByItself;
      if (draft.kept.changes.length > 0) {
        live.keep(draft.kept);
      }
    }
    try {
      // A file of a newer version is only looked at.
      await live.start(() => !this.#options.session.isReadOnly);
    } catch (error) {
      if (this.#live === live) {
        this.leave();
      }
      throw error;
    }
    if (this.#live === live && this.#options.session.isReadOnly) {
      this.leave();
    }
    if (this.#live === live && draft?.kept?.changes.length === 0) {
      this.#followKeptCode(draft);
    }
  }

  /** The server has every change of the draft, and typed code is left: it goes back, or is offered. */
  #followKeptCode(draft: RecoveryDraft): void {
    if (this.#isKeptWanted) {
      this.keptCode = draft.kept?.unsentCode ?? null;
    } else {
      this.#events.keptFound(draft);
    }
  }

  /** The kept code is in the code editor again, or was shown where it has no place. */
  keptCodeDone(): void {
    const draft = this.#keptDraft;
    this.keptCode = null;
    this.#keptDraft = null;
    if (draft !== null) {
      this.#events.keptSettled(draft.diagramId);
    }
  }

  /** The changes that this account left in the browser. */
  async #findKeptDraft(diagramId: string): Promise<RecoveryDraft | null> {
    const { drafts, access } = this.#options;
    try {
      const draftIds = await drafts.idsBeginningWith(keptDraftsStart(diagramId));
      if (draftIds.length === 0) {
        return null;
      }
      const userId = await (access?.readUserId ?? readSignedInUserId)();
      return userId === null ? null : await drafts.read(keptDraftId(diagramId, userId));
    } catch {
      // They stay there, and the next opening looks again.
      return null;
    }
  }

  adopt(diagramId: string): void {
    const { storage, onAdopted } = this.#options;
    const revision = storage.revisionOf(diagramId);
    const access = storage.levelOf(diagramId);
    if (this.#live !== null || revision === null || access === null) {
      return;
    }
    this.#begin(diagramId).startWithOpen({ revision, access });
    onAdopted?.();
  }

  async whenConfirmed(): Promise<boolean> {
    await this.#options.session.whenEditsSettle();
    while (this.isSending && this.waitingCount > 0) {
      await new Promise<void>((resolve) => this.#waiters.push(resolve));
    }
    return this.isInUse && this.waitingCount === 0;
  }

  /**
   * The server is about to make a change for this tab, such as applying a proposal (PR-04.4): it becomes
   * an own undo step with the label when it comes, which `onCome` is told. False when nothing can bring
   * it, as without a live connection.
   */
  async expectOwn(
    batchId: Id,
    label: string,
    onCome: (undoStep: number) => void,
  ): Promise<boolean> {
    if (!this.isInUse) {
      return false;
    }
    this.#expected.set(batchId, onCome);
    try {
      await this.#tellExpected(batchId, label);
      return true;
    } catch {
      // The core has no live document now, such as while the diagram is loaded again.
      this.#expected.delete(batchId);
      return false;
    }
  }

  /** The server did not make that change after all. */
  async expectNoLonger(batchId: Id): Promise<void> {
    if (this.#expected.delete(batchId)) {
      await this.#tellExpected(batchId, null).catch(() => {});
    }
  }

  async #tellExpected(batchId: Id, label: string | null): Promise<void> {
    const core = this.#options.session.liveCore();
    await core.request("live.expect_own", { batch_id: batchId, label });
  }

  async readKept(): Promise<KeptInDraft | null | undefined> {
    const live = this.#live;
    if (live === null || !this.isInUse) {
      return undefined;
    }
    const { diagramId, userId, revision } = {
      diagramId: this.#diagramId,
      userId: live.userId,
      revision: live.revision,
    };
    const waiting = await this.#options.session.liveCore().request("live.read_waiting", {});
    const changes = [...live.keptChanges, ...waiting.changes];
    // What an earlier page left stays in the draft until it has its place.
    const unsentCode = waiting.unsent_code ?? this.#keptDraft?.kept?.unsentCode ?? null;
    if (changes.length === 0 && unsentCode === null) {
      return null;
    }
    return {
      diagramId: userId === null ? diagramId : keptDraftId(diagramId, userId),
      kept: {
        userId,
        revision,
        changes,
        unsentCode,
        isSentByItself: this.isAppUpdated || this.isSendingKept,
      },
    };
  }

  sendKept(): boolean {
    const live = this.#live;
    if (live === null || !this.isInUse || this.#isKeptTooOld) {
      return false;
    }
    if (live.keptChanges.length === 0) {
      this.keptCode = this.#keptDraft?.kept?.unsentCode ?? null;
      return this.keptCode !== null;
    }
    this.#isKeptWanted = true;
    this.#collected ??= { conflicts: [], isAnyRefused: false };
    live.sendKept();
    return true;
  }

  dropKept(): void {
    this.#keptDraft = null;
    this.keptCode = null;
    this.#live?.dropKept();
  }

  followDraft(kept: KeptChanges): void {
    this.#options.storage.followLive(this.#diagramId, kept.revision);
  }

  leave(): void {
    const live = this.#live;
    if (live === null) {
      return;
    }
    this.#live = null;
    this.#pictures.stop();
    this.#access?.stop();
    this.#hadWaiting = false;
    this.#wasSending = false;
    this.#keptDraft = null;
    this.#isKeptWanted = false;
    this.#isKeptTooOld = false;
    this.keptCode = null;
    this.#beforeLock = null;
    this.#lockedBy = null;
    this.#expected.clear();
    this.#showCollected();
    live.close();
    this.#options.storage.setLive(this.#diagramId, false);
    this.#releaseWaiters();
  }

  /** A session for the diagram, in place of the one before. */
  #begin(diagramId: string): LiveSession {
    this.leave();
    const { session, storage, appVersion, timer } = this.#options;
    if (diagramId !== this.#diagramId) {
      // Who else changes it is not known yet.
      this.#pictures = this.#newPictureTurn();
      this.#isUnavailableTold = false;
    }
    this.#diagramId = diagramId;
    this.#isGivenUp = false;
    this.#toldEndReason = null;
    const live: LiveSession = new LiveSession({
      diagramId,
      core: session.liveCore(),
      connection: this.#connection,
      loadDiagram: async () => {
        const bytes = await storage.load(diagramId);
        return {
          revision: storage.revisionOf(diagramId) ?? 0,
          access: storage.levelOf(diagramId) ?? "view",
          open: () => this.#events.openBytes(bytes),
        };
      },
      readLevel: () => storage.readLevel(diagramId),
      typing: {
        whenSettled: () => session.whenEditsSettle(),
        isSettled: () => !session.isOwnChangePending,
      },
      appVersion,
      changeTooLargeText: liveMessages.changeTooLarge,
      beforeReceiving: async (message) => {
        if (this.#live === live) {
          await this.#keepBeforeLock(live, message);
        }
      },
      onReceived: (received) => {
        if (this.#live === live) {
          this.#received(received);
        }
      },
      onAccess: (access) => {
        if (this.#live === live) {
          storage.setLevel(diagramId, access);
          this.#access?.levelTold(access);
        }
      },
      // Also when this one was left: that nobody is here any more is said then.
      onPeople: (message) => {
        // `joined` has this connection too, what follows never.
        const ownCount = message?.type === "joined" ? 1 : 0;
        if (message !== null && message.people.length > ownCount) {
          this.#pictures.meetOthers();
        }
        this.#options.onPeople?.(message);
      },
      onDrawings: (message) => {
        if (this.#live === live) {
          this.#options.onDrawings?.(message);
        }
      },
      onDiscussions: (message) => this.#options.onDiscussions?.(message),
      onProposals: (message) => this.#options.onProposals?.(message),
      onKept: (outcome) => {
        if (this.#live === live) {
          this.#keptTold(outcome);
        }
      },
      onChanged: () => {
        if (this.#live === live) {
          this.#changed(live);
        }
      },
      timer,
    });
    this.#live = live;
    storage.setLive(diagramId, true);
    return live;
  }

  /**
   * Keeps the document as it is when somebody else's lock is about to take the person's changes out of
   * it. A change that is made while the core writes it has the document written once more.
   */
  async #keepBeforeLock(
    live: LiveSession,
    message: LiveBatchMessage | LiveRefusedMessage,
  ): Promise<void> {
    const isLocking =
      message.type === "batch"
        ? lockSetBy(message) === true && message.connection_id !== live.connectionId
        : isLockCode(message.code);
    const mayHaveChanges = live.access !== null && canChange(live.access);
    if (!isLocking || !mayHaveChanges || this.#beforeLock !== null) {
      return;
    }
    const { session, leaveTypedField } = this.#options;
    leaveTypedField?.();
    let document: BeforeLock | null = null;
    let writtenCount = -1;
    for (
      let times = 0;
      times < mostTimesWritten && writtenCount !== live.waitingCount;
      times += 1
    ) {
      await session.whenEditsSettle();
      writtenCount = live.waitingCount;
      const [waiting, bytes] = await Promise.all([
        session
          .liveCore()
          .request("live.read_waiting", {})
          .catch(() => null),
        session.serialize({ markSaved: false, waitsForCode: false }).catch(() => null),
      ]);
      document = { bytes, unsentCode: waiting?.unsent_code ?? null };
    }
    if (this.#live === live) {
      this.#beforeLock = document;
    }
  }

  /** Tells who locked or unlocked the diagram, unless this tab did (DM-12.5). */
  #followLock(message: LiveBatchMessage, isOwn: boolean): void {
    const isLocked = lockSetBy(message);
    if (isLocked === null) {
      return;
    }
    const person = isOwn ? null : personName(message.user_id, message.user_name);
    this.#lockedBy = isLocked ? person : null;
    if (person !== null) {
      (this.#options.showLock ?? showLockNotice)(person, isLocked);
    }
    const unsentCode = isLocked ? (this.#beforeLock?.unsentCode ?? null) : null;
    if (unsentCode !== null) {
      // It stays in the code editor, and is sent after unlocking.
      const text = liveMessages.conflicts.codeNotApplied(lockReason(person));
      this.#keepForCopy(this.#beforeLock?.bytes ?? null);
      this.#tellInList([{ text, lostText: typedTextOf(unsentCode), isLostTextUnsaid: true }]);
    }
    if (!isLocked) {
      this.#beforeLock = null;
    }
  }

  /** The document that has the changes which the lock refused with this message. */
  #documentLockedOut({ message }: LiveReceived): ArrayBuffer | null {
    const draft = this.#keptDraft;
    const isKept =
      message.type === "refused" &&
      (draft?.kept?.changes.some((change) => change.message.batch_id === message.batch_id) ??
        false);
    return (isKept ? draft?.bytes : this.#beforeLock?.bytes) ?? null;
  }

  #received(received: LiveReceived): void {
    const { message } = received;
    let typedTexts: string[] = [];
    if (message.type === "batch") {
      const connectionId = this.#live?.connectionId ?? null;
      const isOwn =
        received.ownStep !== undefined ||
        (connectionId !== null && message.connection_id === connectionId);
      if (!isOwn && !received.isOwn && restoredVersionOf(message) !== null) {
        typedTexts = this.#removedObjects?.takeTypedTexts() ?? [];
      } else {
        this.#removedObjects?.tell(message, isOwn);
      }
      if (isOwn || received.isOwn) {
        this.#pictures.changedHere();
      } else {
        this.#pictures.changedByOther();
      }
      const { revision, updated_at: savedAt } = message;
      this.#options.storage.followLive(this.#diagramId, revision, savedAt);
      this.#events.stored(savedAt);
      this.#options.onBatch?.(message, isOwn || received.isOwn);
      this.#followLock(message, isOwn || received.isOwn);
    } else if (this.#lockedBy === null && received.notApplied.length === 0) {
      // The refusal of a change that was gone already is no sign of a lock to come.
      this.#beforeLock = null;
    }
    this.#tellConflicts(received, typedTexts);
    this.#tellExpectedCame(received);
    this.#followAnswers();
  }

  #tellExpectedCame({ message, ownStep }: LiveReceived): void {
    const tellCame = this.#expected.get(message.batch_id);
    if (ownStep !== undefined && tellCame !== undefined) {
      this.#expected.delete(message.batch_id);
      tellCame(ownStep);
    }
  }

  /** Once the server has answered every change, those who wait for that hear it. */
  #followAnswers(): void {
    if (this.waitingCount > 0) {
      return;
    }
    this.#showCollected();
    if (this.#hadWaiting) {
      this.#hadWaiting = false;
      this.#events.confirmed();
      this.#pictures.confirmed();
    }
    this.#releaseWaiters();
  }

  /** What became of the changes of an earlier page. */
  #keptTold(outcome: KeptOutcome): void {
    const draft = this.#keptDraft;
    if (draft === null) {
      return;
    }
    this.#isKeptTooOld ||= outcome === "too_old";
    if (outcome === "settled" && !draft.kept?.unsentCode) {
      this.#keptDraft = null;
      this.#events.keptSettled(draft.diagramId);
    } else if (outcome === "settled") {
      this.#followKeptCode(draft);
    } else {
      this.#events.keptFound(draft);
    }
    this.#followAnswers();
  }

  /** Tells what came in while everything that waited was sent: in a list when something was refused. */
  #showCollected(): void {
    const collected = this.#collected;
    this.#collected = null;
    if (collected === null || collected.conflicts.length === 0) {
      return;
    }
    if (collected.isAnyRefused) {
      this.refusedChanges = [...this.refusedChanges, ...collected.conflicts];
    } else {
      (this.#options.showConflicts ?? showConflictNotice)(collected.conflicts);
    }
  }

  /**
   * Tells what became of the changes that met somebody else's: one notice for a message, or all of
   * them together after coming back with changes that waited. `typedTexts` were in fields that went
   * with a Restore, whose one sentence is there then.
   */
  #tellConflicts(received: LiveReceived, typedTexts: readonly string[]): void {
    const live = this.#live;
    if (live === null) {
      return;
    }
    const conflicts = conflictsOf(received, {
      ownUserId: live.ownUserId,
      nameOf: (userId) => live.nameOf(userId),
    });
    const [first] = conflicts;
    if (first !== undefined && typedTexts.length > 0) {
      const lostTexts = first.lostText === null ? typedTexts : [first.lostText, ...typedTexts];
      conflicts[0] = { ...first, lostText: lostTexts.join("\n\n") };
    }
    const isLockedOut = received.notApplied.some(({ code }) => isLockCode(code));
    if (isLockedOut) {
      this.#keepForCopy(this.#documentLockedOut(received));
      this.#tellInList(conflicts);
    } else if (this.#collected !== null) {
      this.#collected.conflicts.push(...conflicts);
      this.#collected.isAnyRefused ||= received.notApplied.length > 0;
    } else if (conflicts.length > 0) {
      (this.#options.showConflicts ?? showConflictNotice)(conflicts);
    }
  }

  /** What waits, or what became of the connection, is something else than before. */
  #changed(live: LiveSession): void {
    this.#hadWaiting ||= this.waitingCount > 0;
    if (!this.isSending) {
      this.#releaseWaiters();
    }
    const isSending = this.isSending && live.state === "live";
    if (isSending && !this.#wasSending && this.waitingCount > 0) {
      this.#collected ??= { conflicts: [], isAnyRefused: false };
    }
    this.#wasSending = isSending;
    if (live.state === "live") {
      this.#isUnavailableTold = false;
    }
    const endReason = live.state === "ended" ? live.endReason : null;
    if (endReason !== this.#toldEndReason) {
      this.#toldEndReason = endReason;
      if (endReason !== null) {
        this.#access?.ended(endReason, live);
        if (endReason === "diagram_changed") {
          this.#events.changedWhileAway();
        } else if (endReason === "app_updated") {
          this.#events.appUpdated();
        }
      }
    }
    if (live.state === "unavailable" && !this.#isGivenUp) {
      // Once only: from here on the revision is the one of the last whole save.
      this.#isGivenUp = true;
      const { storage } = this.#options;
      storage.setLive(this.#diagramId, false);
      // The document has everything up to here, also when a later one was loaded and not opened.
      storage.followLive(this.#diagramId, live.revision);
      this.#events.unavailable();
      if (!this.#isUnavailableTold && live.access !== null && canChange(live.access)) {
        this.#isUnavailableTold = true;
        (this.#options.showUnavailable ?? showUnavailableNotice)();
      }
      if (this.#keptDraft !== null && this.keptCode === null) {
        // They can only come back with the whole document.
        this.#events.keptFound(this.#keptDraft);
      }
    }
  }

  #releaseWaiters(): void {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const release of waiters) {
      release();
    }
  }
}
