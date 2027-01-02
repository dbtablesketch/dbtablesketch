// Where the open diagram comes from and where it is saved (PG-08, PG-09, PG-11), on top of
// CoreSession: open from browser storage or a file, Save (serialize, then BrowserStorage and the
// linked file, PG-09.6, or a download while Download is the save place, D4), Save as (This device,
// Browser or Download, which moves the save place), and recovery drafts shortly after every
// change (PG-08.3). CoreSession only knows the core; this controller knows storage.
import { isDiagramFileName, readDiagramFile } from "@dbtablesketch/file-format";
import type { Dialect, RelationshipStyle, TypeCatalog } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import {
  describeStorageProblem,
  diagramFileName,
  linkedFilePath,
  type LinkedFile,
  type SavePlace,
  type SaveStatus,
  type SaveStatusPlace,
} from "./save-places.ts";
import { AutosaveTimer } from "./autosave-timer.ts";
import type { UntouchedDocument } from "./untouched-diagrams.ts";
import {
  findNewerBrowserCopy,
  haveSameBytes,
  laterMeetingWithFile,
  type NewerBrowserCopy,
} from "./browser-copy-merge.ts";
import type { FileChangedNotice } from "./file-changed-notice.ts";
import type { FileMerge, FileMergeOutcome, MergeQuestion } from "./file-merge.svelte.ts";
import type {
  ChangedPlace,
  MergeAnswer,
  MergedChanges,
  MergeRefusal,
  MergeSource,
} from "./merge-view.ts";
import {
  settingsChangesOf,
  settingsOperationsOf,
  settingsValuesOf,
} from "./diagram-settings-values.ts";
import { currentTimeIso } from "./saved-time.ts";

import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
import type { LiveSavingEvents, LiveSavingPort } from "#lib/features/live/live-saving-port.ts";
import { parseTypeText, typeText } from "#lib/features/tables-panel/column-type-text.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import {
  isSameStamp,
  type FileLink,
  type FileLinks,
  type FileStamp,
} from "#lib/storage/file-links.ts";
import {
  askWritePermission,
  hasFileNamed,
  hasReadPermission,
  hasWritePermission,
  linkedFileProblemOf,
  readFileStamp,
  readLinkedFile,
  writeLinkedFile,
  type FileStorage,
  type LinkedFileProblem,
  type OpenedFile,
} from "#lib/storage/file-storage.ts";
import { importedDiagramName } from "#lib/storage/imported-files.ts";
import {
  DraftWriter,
  type BrowserCopyBase,
  type RecoveryDraft,
  type RecoveryDrafts,
} from "#lib/storage/recovery-drafts.ts";
import {
  isLevelTooLow,
  StorageError,
  storageProblemOf,
  type DiagramSummary,
  type StorageAdapter,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";
import type { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

export type DiagramLoadStatus = "loading" | "ready" | "not_found" | "failed";

/**
 * How the person's access ended while the diagram was open (TM-03.5), as a refused save or the live
 * connection told it: `lowered` may still look at the diagram, `gone` has no part in it any more, or
 * it was deleted, and `deleted` when the server said so.
 */
export type EndedAccess = "lowered" | "gone" | "deleted";

export type SaveResult =
  /** `isMerged` when changes of the linked file came in, which the message about them says (PG-19.2). */
  | { ok: true; fileProblem: LinkedFileProblem | null; isMerged?: true }
  | { ok: false; reason: "read_only" }
  /** The person is signed out, which the editor's banner says (RT-04.4). */
  | { ok: false; reason: "signed_out" }
  /** The page has to be loaded again, which the editor's banner says too (RT-04.8). */
  | { ok: false; reason: "app_updated" }
  /** Everything but the typed code is saved, which has errors or does not fit (RT-06.2). */
  | { ok: false; reason: "code_waits"; hasErrors: boolean }
  /** The diagram was never saved: nothing is written and the editor opens Save as (PG-11.3). */
  | { ok: false; reason: "never_saved" }
  /** The question about a changed file waits, or was answered without a save. */
  | { ok: false; reason: "file_changed"; fileName: string }
  /** The changes of the linked file could not be taken, so nothing is written: `message` says why. */
  | { ok: false; reason: "not_merged"; message: string }
  | {
      ok: false;
      reason: "storage";
      problem: StorageProblem;
      /**
       * The file downloaded anyway while Download is the save place, so the work still leaves a
       * browser that keeps nothing (private windows); absent otherwise.
       */
      downloadedAs?: string;
    };

/** A place that changed since this tab last read or wrote it. */
type ChangeElsewhere =
  | { place: "other_tab"; found: NewerBrowserCopy }
  | { place: "file"; link: FileLink; stamp: FileStamp };

/** What became of the changes made elsewhere, before anything is written. */
type TakenChanges = {
  /** Null when the save goes on. */
  result: SaveResult | null;
  mayWriteFile: boolean;
  isOverwriteAllowed: boolean;
  /** The person chose to open the other version, so nothing was merged into it. */
  isVersionOpened?: true;
};

/** Save as > Save: saved, stopped to ask Replace (D9), or the folder window was cancelled. */
export type SaveAsOutcome =
  { outcome: "saved"; result: SaveResult } | { outcome: "asking" } | { outcome: "cancelled" };

/** What Save as was given: the place and the typed file name (PG-11.1). */
export type SaveAsChoice = { place: SavePlace; fileName: string };

type ControllerOptions = {
  session: CoreSession;
  storage: StorageAdapter;
  files: FileStorage;
  /** Each diagram's linked file (PG-09.5), kept in browser storage. */
  fileLinks: FileLinks;
  recoveryDrafts: RecoveryDrafts;
  /** How long after the last change a recovery draft is written. */
  draftDelayMilliseconds?: number;
  /** The current time as ISO 8601. */
  now?: () => string;
  /** Asked to keep the app's storage after the first browser save of the page (PG-08.8). */
  persistence?: StoragePersistence;
  /**
   * Whether autosave is on in static mode (PG-17.2); off when not given, so tests opt in. Server
   * mode reads the diagram's `autosave_seconds` instead (DM-03.4) and ignores this.
   */
  isAutosaveOn?: () => boolean;
  /** How long after the last change autosave runs (PG-17.1). */
  autosaveQuietMilliseconds?: number;
  /**
   * The longest a change waits for autosave while changes keep coming in static mode (PG-17.1).
   * Server mode waits the diagram's `autosave_seconds` (DM-03.3).
   */
  autosaveLongestWaitMilliseconds?: number;
  /**
   * How long one second of `autosave_seconds` lasts in server mode: 1000, unless a test shortens
   * the waits.
   */
  autosaveSecondMilliseconds?: number;
  /**
   * Whether `storage` is the server's (server mode, SV-06.9): a saved diagram's place is then
   * `server`, and hiding the tab with unsaved changes autosaves at once.
   */
  isServerStorage?: boolean;
  /**
   * Server mode (TM-03.4): whether the person's level lets them save; without it nothing is saved,
   * by hand or by autosave. Always when not given.
   */
  isSavingAllowed?: () => boolean;
  /**
   * Server mode (TM-03.5): called when a save was refused because the person may not change the
   * diagram any more, once `endedAccess` says so.
   */
  onAccessEnded?: (endedAccess: EndedAccess) => void;
  /**
   * Server mode (DM-01.6): called after each successful server write (Save, autosave, saving
   * before leaving), once the save has answered, so the save request always goes before any
   * thumbnail work. What it does never changes the save's result or status.
   */
  afterServerSave?: (diagramId: string) => void;
  /** Server mode (RT-07.1): loads what makes a stored diagram live; without it all is saved whole. */
  loadLive?: (events: LiveSavingEvents) => Promise<LiveSavingPort>;
  /**
   * Called when autosave, or opening the diagram from the list, finds the linked file changed on
   * disk: once for each change of the file, and not for one that Save already asked about.
   */
  onFileChanged?: (notice: FileChangedNotice) => void;
  /**
   * Loads the merge of a linked file that changed elsewhere (PG-19); without it, or when it does not
   * load, Save asks which version to keep.
   */
  loadFileMerge?: () => Promise<typeof import("./file-merge.svelte.ts")>;
  /** Called after a save that took changes of the linked file into the open diagram (PG-19.2). */
  onMerged?: (merged: MergedChanges) => void;
};

export class DiagramStorageController {
  readonly #session: CoreSession;
  readonly #storage: StorageAdapter;
  readonly #files: FileStorage;
  readonly #fileLinks: FileLinks;
  readonly #recoveryDrafts: RecoveryDrafts;
  readonly #draftWriter: DraftWriter;
  readonly #now: () => string;
  readonly #persistence: StoragePersistence | null;
  readonly #isAutosaveOn: () => boolean;
  readonly #autosaveTimer: AutosaveTimer;
  readonly #isServerStorage: boolean;
  readonly #isSavingAllowed: () => boolean;
  readonly #autosaveSecondMilliseconds: number;
  readonly #onAccessEnded: ((endedAccess: EndedAccess) => void) | null;
  readonly #afterServerSave: ((diagramId: string) => void) | null;
  readonly #onFileChanged: ((notice: FileChangedNotice) => void) | null;
  readonly #loadFileMerge: ControllerOptions["loadFileMerge"] | null;
  readonly #onMerged: ((merged: MergedChanges) => void) | null;
  readonly #loadLive: ControllerOptions["loadLive"] | null;
  /** Saves the changes of a diagram on a server as they are made (RT-07.1); null until loaded. */
  #live = $state.raw<LiveSavingPort | null>(null);
  #liveLoading: Promise<LiveSavingPort | null> | null = null;
  /** Whether the diagram was live when the core crashed. */
  #wasLiveAtCrash = false;
  /** When the draft was written that was dropped last, since the server had its changes. */
  #droppedDraftAt: string | null = null;
  /** A draft whose changes came back while others wait: it goes once the server has those too. */
  #answeredDraftId: string | null = null;
  /** The changed file the user was last told or asked about, by its stamp on disk. */
  #toldFileStamp: FileStamp | null = null;
  /** The `autosave_seconds` the timer was last set to follow (server mode, DM-05.6). */
  #followedAutosaveSeconds: number | null | undefined = undefined;

  status = $state<DiagramLoadStatus>("loading");
  /** Why the diagram could not be opened, when status is `failed`. */
  loadProblem = $state<string | null>(null);
  /** When the diagram was last saved in this browser; null when it never was. */
  savedAt = $state<string | null>(null);
  /**
   * The file the diagram is linked to (PG-09.5): Save writes it too. Null when the diagram has no
   * link or the browser cannot write files.
   */
  link = $state.raw<FileLink | null>(null);
  #baseOfLinkedFile: ArrayBuffer | null = null;
  /**
   * What was merged from the linked file, until the merged diagram is stored: kept in the browser
   * before, a page that closes in between would take the file's changes for ones it has.
   */
  #metFileToKeep: { stamp: FileStamp; bytes: ArrayBuffer } | null = null;
  #baseOfBrowserCopy: BrowserCopyBase | null = null;
  /**
   * The file Save downloads again while Download is the diagram's save place (D4); null for a
   * linked diagram or one kept only in the browser.
   */
  downloadFileName = $state<string | null>(null);
  /** Asked when the name chosen in Save as > This device is already in the folder (D9). */
  replaceQuestion = $state<{ fileName: string; folderName: string } | null>(null);
  /** Why the last Save to browser storage failed (PG-08.5); null after a successful one. */
  storageProblem = $state<StorageProblem | null>(null);
  /**
   * Server mode (SV-06.10): the last save answered 409 `revision_conflict`, so the diagram was
   * saved in another tab or browser. Autosave and Save wait until Reload or Save as a copy
   * answers it; closing the dialog keeps it. Null when not asking.
   */
  conflictQuestion = $state<{
    storedRevision: number | null;
    /** The diagram changed while this tab was away for too long to follow it (RT-04.6). */
    isAfterBeingAway?: boolean;
  } | null>(null);
  /** Whether the conflict dialog is on screen; closed, the question still waits. */
  isConflictDialogOpen = $state(false);
  /**
   * Server mode (TM-03.5): a save was refused because the person's access ended. Nothing is sent from
   * then on; the changes stay on screen and in the recovery draft until the diagram is opened again.
   */
  endedAccess = $state<EndedAccess | null>(null);
  isSaving = $state(false);
  /**
   * The linked file changed on disk since the app last read or wrote it and cannot be merged (PG-09.7):
   * Save stopped and the editor asks to Overwrite, Open the file's version or Cancel, with the
   * `refusal` when there is one (PG-19.8). With `place` it is about what another tab saved (PG-19.6).
   * Null when not asking.
   */
  fileChangedQuestion = $state<{
    fileName: string;
    refusal?: MergeRefusal;
    place?: "other_tab";
  } | null>(null);
  /** What Save asks about the changes made elsewhere that contradict the ones here (PG-19.3). */
  mergeQuestion = $state.raw<MergeQuestion | null>(null);
  /** The save that merges, its question included: a second Save is the same one. */
  #mergingSave: Promise<SaveResult> | null = null;
  /** Settles once the document that is being written is. */
  #documentWrite: Promise<void> = Promise.resolve();
  /**
   * The place that autosave, or opening the diagram, found changed and left alone (PG-19.6, PG-19.7):
   * the save status says so until a save has taken the changes.
   */
  #changedPlace = $state<ChangedPlace | null>(null);
  /** What another tab saved, while Save asks whether to overwrite it. */
  #askedBrowserCopy: BrowserCopyBase | null = null;
  /** The write permission asked for on the click that answered the question. */
  #permissionOnAnswer: Promise<boolean> | null = null;
  /**
   * An autosave could not write the linked file because the browser has not given permission
   * since the page loaded (PG-17.3): the file waits for a click on the save status or Save.
   * Cleared by any write of the file.
   */
  isWaitingForFilePermission = $state(false);
  /**
   * Unsaved changes from an earlier visit (a crash or a closed tab), newer than the saved
   * diagram; the editor offers to restore or discard them (PG-08.3).
   */
  recoveryDraft = $state.raw<RecoveryDraft | null>(null);
  /**
   * Serialize marks the document saved in the core even when writing it then fails or the user
   * cancels the file picker, so the controller remembers that the changes are still unsaved.
   */
  #hasUnwrittenChanges = $state(false);
  /**
   * The newest bytes this visit knows of, from the last open or save, and when they were known:
   * a crashed core cannot be serialized, so they reopen the diagram (CR-02.4).
   */
  #lastKnownBytes: ArrayBuffer | null = null;
  #lastKnownAt = "";
  #lastKnownDiagramId: string | null = null;
  /** The server's own sentence for the last failed save (server mode, `failed`); null otherwise. */
  #storageProblemMessage = $state<string | null>(null);
  /** Whether the diagram had unsaved changes when the core crashed (the restart clears isDirty). */
  #wasDirtyAtCrash = false;
  /**
   * Settles once every save started so far has answered: a server save waits for it (DM-03.7), and
   * so does tagging a version (VH-01.2).
   */
  #saveQueue: Promise<void> = Promise.resolve();
  /** Server mode: the saves started and not yet answered or skipped, this one included. */
  #unfinishedServerSaveCount = 0;
  /** Whether the diagram was opened from a link (PG-04.4): only Save stores it the first time. */
  #isLinkDraft = false;
  /** Whether the document was handed over unsaved, so no storage can open it again by itself. */
  #isOpenedUnsaved = false;
  /** The Save as > This device choice waiting for the Replace answer (D9). */
  #choiceToReplace: { folder: FileSystemDirectoryHandle; fileName: string } | null = null;

  constructor(options: ControllerOptions) {
    this.#session = options.session;
    this.#storage = options.storage;
    this.#files = options.files;
    this.#fileLinks = options.fileLinks;
    this.#recoveryDrafts = options.recoveryDrafts;
    this.#now = options.now ?? currentTimeIso;
    this.#persistence = options.persistence ?? null;
    this.#isServerStorage = options.isServerStorage ?? false;
    this.#isSavingAllowed = options.isSavingAllowed ?? (() => true);
    this.#onAccessEnded = options.onAccessEnded ?? null;
    this.#afterServerSave = options.afterServerSave ?? null;
    this.#onFileChanged = options.onFileChanged ?? null;
    this.#loadFileMerge = options.loadFileMerge ?? null;
    this.#onMerged = options.onMerged ?? null;
    this.#loadLive = options.loadLive ?? null;
    // Server mode: autosave is a setting of the diagram, the same in every browser (DM-03.4).
    this.#isAutosaveOn = this.#isServerStorage
      ? () => this.#session.autosaveSeconds !== null
      : (options.isAutosaveOn ?? (() => false));
    this.#autosaveSecondMilliseconds = options.autosaveSecondMilliseconds ?? 1000;
    this.#autosaveTimer = new AutosaveTimer({
      save: () => this.#autosave(),
      quietMilliseconds: options.autosaveQuietMilliseconds,
      longestWaitMilliseconds: options.autosaveLongestWaitMilliseconds,
    });
    this.#draftWriter = new DraftWriter({
      diagramId: "",
      drafts: this.#recoveryDrafts,
      readDocument: () => this.#session.serialize({ markSaved: false }),
      readBase: () => this.#baseOfBrowserCopy,
      readKept: async () => this.#live?.readKept(),
      delayMilliseconds: options.draftDelayMilliseconds,
      now: () => this.#now(),
      // A draft that cannot be written is not reported: Save says what is wrong with storage.
      onProblem: () => undefined,
    });
  }

  /** The open diagram's name, from the core (it follows renames, undo and redo). */
  /** The diagram's line notation (RL-10), a diagram setting. */
  get relationshipStyle(): RelationshipStyle {
    return this.#session.relationshipStyle;
  }

  get diagramName(): string {
    return this.#session.diagramName;
  }

  get dialect(): string {
    return this.#session.dialect;
  }

  /** The linked folder and file name for the top bar (D9, D10); null without a link. */
  get linkedFile(): LinkedFile | null {
    const link = this.link;
    if (!link) {
      return null;
    }
    return { folderName: link.folderHandle?.name ?? null, fileName: link.fileName };
  }

  /**
   * Where Save writes now (PG-11.2): the linked file (and the browser), the browser and a
   * download (D4), or the browser alone. Null for a diagram never saved: Save then opens Save as.
   * In server mode always the server (DM-03.1, D2 of the server-saving plan): a diagram the server
   * does not have yet is created there by its first save, so Save never asks where.
   */
  get savePlace(): SaveStatusPlace | null {
    if (this.#isServerStorage) {
      return "server";
    }
    if (this.link) {
      return "device";
    }
    if (this.downloadFileName !== null) {
      return "download";
    }
    if (this.savedAt === null) {
      return null;
    }
    return this.#isServerStorage ? "server" : "browser";
  }

  /** What the top bar's save status says (PG-11.3), as on the design preview. */
  get saveStatus(): SaveStatus {
    const place = this.savePlace;
    if (place === null) {
      return { kind: "never_saved" };
    }
    const fileName = this.link?.fileName ?? this.downloadFileName;
    const waitingCount = this.#live?.isOffline ? this.#live.waitingCount : 0;
    if (waitingCount > 0) {
      return { kind: "offline", place, fileName, waitingCount };
    }
    const isCodeWaiting = this.#live?.hasUnsentCode ?? false;
    const isSending =
      this.#live?.isSending &&
      (isCodeWaiting ? this.#live.waitingCount > 0 : this.hasUnsavedChanges);
    if (this.isSaving || isSending) {
      return { kind: "saving", place, fileName };
    }
    // SV-06.11: static mode keeps its words (the save's toast says what went wrong).
    const reason = this.storageProblemReason;
    const isKeptHere = this.endedAccess !== null && this.hasUnsavedChanges;
    if (this.#isServerStorage && (reason !== null || isKeptHere)) {
      return { kind: "not_saved", place, fileName, reason: reason ?? "" };
    }
    if (isCodeWaiting) {
      return { kind: "code_waits", hasErrors: this.#hasCodeErrors };
    }
    if (this.#changedPlace !== null) {
      return {
        kind: this.#changedPlace === "file" ? "changed_elsewhere" : "changed_in_other_tab",
      };
    }
    if (this.hasUnsavedChanges || this.savedAt === null) {
      return { kind: "unsaved", place, fileName };
    }
    return { kind: "saved", place, fileName, savedAt: this.savedAt };
  }

  get #hasCodeErrors(): boolean {
    return (this.#session.codeWriter?.errorCount ?? 0) > 0;
  }

  /**
   * Why the last save failed, in words for the user: the server's own message for a failed server
   * save (SV-06.11), otherwise the sentence for the storage problem; null after a successful save.
   */
  get storageProblemReason(): string | null {
    if (this.storageProblem === null) {
      return null;
    }
    return (
      this.#storageProblemMessage ??
      describeStorageProblem(this.storageProblem, this.#isServerStorage)
    );
  }

  /** Whether there are changes that are neither in browser storage nor in a file. */
  get hasUnsavedChanges(): boolean {
    return (
      this.#session.isDirty || this.#hasUnwrittenChanges || (this.#live?.isSendingKept ?? false)
    );
  }

  /**
   * Whether the open document is the one that was saved whole last. False while it is being saved,
   * since nobody knows yet whether the server took it.
   */
  get isDocumentSaved(): boolean {
    return !this.isSaving && !this.hasUnsavedChanges;
  }

  /**
   * Server mode (DM-03.1): whether Save has nothing to send, so it sends no request. A diagram the
   * server never saved always has something to send.
   */
  get #hasNothingToSaveOnServer(): boolean {
    return this.#isServerStorage && !this.hasUnsavedChanges && this.savedAt !== null;
  }

  /**
   * Server mode (RT-07.1): whether every change goes to the server as it is made, so nothing here
   * saves the whole diagram and the autosave setting has no effect.
   */
  get isLive(): boolean {
    return this.#live?.isInUse ?? false;
  }

  /** The editor closes: nothing is sent or received any more. */
  closeLive(): void {
    this.#live?.leave();
  }

  /** What makes a diagram live, loaded once; null in static mode and when it cannot be loaded. */
  #liveSaving(): Promise<LiveSavingPort | null> {
    this.#liveLoading ??= (async () => {
      try {
        this.#live =
          (await this.#loadLive?.({
            openBytes: (bytes) => this.#openLoaded(bytes),
            stored: (savedAt) => (this.savedAt = savedAt),
            confirmed: () => this.#changesConfirmed(),
            picturesDue: () => this.#tellServerSaved(this.#session.documentId ?? ""),
            keptFound: (draft) => (this.recoveryDraft = draft),
            keptSettled: (draftId) => void this.#dropKeptDraft(draftId),
            changedWhileAway: () => this.#askAfterBeingAway(),
            appUpdated: () => void this.keepForNextPage(),
            unavailable: () => {
              if (this.canAutosave && this.hasUnsavedChanges) {
                this.#autosaveTimer.noteChange();
              }
            },
          })) ?? null;
      } catch {
        // Without it the diagram is saved whole; the next opening tries again.
        this.#liveLoading = null;
      }
      return this.#live;
    })();
    return this.#liveLoading;
  }

  /** Loads and opens a saved diagram, which is live from then on where there is live editing. */
  async #openStored(diagramId: string, keptDraft?: RecoveryDraft | null): Promise<void> {
    const live = await this.#liveSaving();
    if (live !== null) {
      await live.open(diagramId, keptDraft);
      return;
    }
    await this.#openLoaded(await this.#storage.load(diagramId));
  }

  #openLoaded(bytes: ArrayBuffer): Promise<void> {
    this.regainAccess();
    return this.#openBytes(bytes);
  }

  /** Live: the server has every change of the person's. */
  #changesConfirmed(): void {
    const diagramId = this.#session.documentId;
    if (diagramId !== null) {
      void this.#dropDraftOfThisVisit(diagramId);
    }
  }

  /** The recovery draft that was written since the server last had every change. */
  async #dropDraftOfThisVisit(diagramId: string): Promise<void> {
    this.#draftWriter.cancel();
    await this.#draftWriter.flush();
    const writtenAt = this.#draftWriter.lastWrittenAt;
    // One that is still offered has more than what this visit made.
    if (
      (writtenAt === this.#droppedDraftAt && this.#answeredDraftId === null) ||
      this.hasUnsavedChanges ||
      this.recoveryDraft !== null
    ) {
      return;
    }
    this.#droppedDraftAt = writtenAt;
    await this.#removeDrafts(diagramId);
    if (this.#answeredDraftId !== null) {
      await this.#recoveryDrafts.remove(this.#answeredDraftId).catch(() => undefined);
      this.#answeredDraftId = null;
    }
  }

  /** The diagram's draft and the one that this visit wrote, which can have an id of its own. */
  async #removeDrafts(diagramId: string): Promise<void> {
    const { lastWrittenId } = this.#draftWriter;
    await this.#recoveryDrafts.remove(diagramId).catch(() => undefined);
    if (lastWrittenId !== null && lastWrittenId !== diagramId) {
      await this.#recoveryDrafts.remove(lastWrittenId).catch(() => undefined);
    }
  }

  /** Live: the server answered all that an earlier page had left. */
  async #dropKeptDraft(draftId: string): Promise<void> {
    if (this.recoveryDraft?.diagramId === draftId) {
      this.recoveryDraft = null;
    }
    if (this.#session.isDirty) {
      // Written again with what waits now, unless the server has that before.
      this.#answeredDraftId = draftId;
      this.noteChange();
      return;
    }
    await this.#draftWriter.flush();
    await this.#recoveryDrafts.remove(draftId).catch(() => undefined);
  }

  /** Live, after more than a day away with changes that wait (RT-04.6): nothing of them is sent. */
  #askAfterBeingAway(): void {
    this.storageProblem = "conflict";
    this.conflictQuestion = { storedRevision: null, isAfterBeingAway: true };
    this.isConflictDialogOpen = true;
  }

  /**
   * Live, before the page is loaded again after an update of the server (RT-04.8): the draft has all
   * that waits, and the next page sends it. False when the browser did not store it.
   */
  async keepForNextPage(): Promise<boolean> {
    await this.#session.whenEditsSettle();
    const diagramId = this.#session.documentId;
    if (diagramId === null || !this.hasUnsavedChanges) {
      return true;
    }
    this.#draftWriter.diagramId = diagramId;
    this.#draftWriter.schedule();
    await this.#draftWriter.flush();
    return this.#draftWriter.lastProblem === null;
  }

  /** A diagram that was just saved whole is live from now on, unless it has changed since. */
  async #goLive(diagramId: string): Promise<void> {
    const live = await this.#liveSaving();
    // Nothing is waited for from here on, or a change could come in between and never be sent.
    if (
      this.#session.isSettled &&
      this.#session.documentId === diagramId &&
      !this.#hasUnwrittenChanges
    ) {
      live?.adopt(diagramId);
    }
  }

  /** Save while live sends nothing of its own; null when the diagram has to be saved whole. */
  async #saveLive(live: LiveSavingPort): Promise<SaveResult | null> {
    if (await live.whenConfirmed()) {
      return live.hasUnsentCode
        ? { ok: false, reason: "code_waits", hasErrors: this.#hasCodeErrors }
        : { ok: true, fileProblem: null };
    }
    if (live.isSignedOut) {
      return { ok: false, reason: "signed_out" };
    }
    if (live.isAppUpdated) {
      return { ok: false, reason: "app_updated" };
    }
    return this.isLive ? { ok: false, reason: "storage", problem: "offline" } : null;
  }

  /**
   * What the linked file had when this tab last read or wrote it, byte for byte (PG-19.1): the base of
   * a merge with a file that changed since. Null without a link, and while nothing is known of it.
   */
  get baseOfLinkedFile(): ArrayBuffer | null {
    return this.#baseOfLinkedFile;
  }

  /**
   * The saved diagram in this browser that the open one started from: what this tab opened or last
   * saved (PG-19.1). Always null in server mode, where the server has every revision.
   */
  get baseOfBrowserCopy(): BrowserCopyBase | null {
    return this.#baseOfBrowserCopy;
  }

  #keepBaseOfBrowserCopy(summary: DiagramSummary | null, bytes: ArrayBuffer | null): void {
    this.#baseOfBrowserCopy =
      this.#isServerStorage || bytes === null
        ? null
        : { savedAt: summary?.savedAt ?? null, renamedAt: summary?.renamedAt, bytes };
  }

  /** Opens a diagram saved in this browser, and finds unsaved changes from an earlier visit. */
  async openSaved(diagramId: string): Promise<void> {
    this.#isOpenedUnsaved = false;
    this.#baseOfBrowserCopy = null;
    this.#metFileToKeep = null;
    await this.#open(async () => {
      // Read before the diagram: when another tab saves in between, its save then counts as a newer one.
      const summaryBefore = this.#isServerStorage ? null : await this.#savedSummaryOf(diagramId);
      await this.#openStored(diagramId);
      const summary = summaryBefore ?? (await this.#savedSummaryOf(diagramId));
      this.savedAt = summary?.savedAt ?? this.#storage.savedAtOf?.(diagramId) ?? null;
      this.#keepBaseOfBrowserCopy(summary, this.#lastKnownBytes);
      // Blocked storage opens the diagram without its link; Save then writes browser storage only.
      const link = await this.#fileLinks.read(diagramId).catch(() => null);
      this.#baseOfLinkedFile = link && (await this.#fileLinks.readBase(link).catch(() => null));
      this.link = link;
      this.downloadFileName = this.link ? null : (summary?.downloadFileName ?? null);
    });
    await this.#findRecoveryDraft(diagramId);
  }

  /**
   * Opens a file from the computer; it joins the list when it is saved (D10). A `.dbts.json` file
   * with a handle becomes the diagram's linked file (PG-09.5). An SQL, DBML or schema.rb
   * file becomes a new diagram named after it, and is never linked, so Save never writes over it.
   * `isLinkDraft` says it was made from a link that holds a schema: autosave leaves it alone until
   * Save has stored it, in server mode too (PG-04.4, PG-17.4).
   */
  async openFile(file: OpenedFile, { isLinkDraft = false } = {}): Promise<void> {
    this.#isLinkDraft = isLinkDraft;
    this.#isOpenedUnsaved = true;
    this.#baseOfBrowserCopy = null;
    this.#metFileToKeep = null;
    const importedName = importedDiagramName(file.name);
    this.#live?.leave();
    await this.#open(async () => {
      await this.#openBytes(file.bytes, importedName);
      const documentId = this.#session.documentId ?? "";
      // In server mode the diagram's only save place is the server (D2), so a file is never linked.
      if (!this.#isServerStorage && file.handle && isDiagramFileName(file.name)) {
        await this.#keepLink(
          {
            diagramId: documentId,
            fileHandle: file.handle,
            // The open picker gives no folder (D10).
            folderHandle: null,
            fileName: file.name,
            stamp: file.stamp,
          },
          file.bytes,
        );
      } else {
        this.link = null;
        this.#baseOfLinkedFile = null;
      }
      const summary = await this.#savedSummaryOf(documentId);
      this.savedAt = summary?.savedAt ?? null;
      // The file takes the place of a copy from before, so only what is saved after this is newer.
      this.#keepBaseOfBrowserCopy(summary, this.#lastKnownBytes);
      this.downloadFileName = this.link ? null : (summary?.downloadFileName ?? null);
    });
  }

  /**
   * Call after every change to the document: a recovery draft is written shortly after the
   * last of a burst of changes (PG-08.3).
   */
  noteChange(): void {
    if (this.#session.documentId && !this.#session.isReadOnly) {
      this.#draftWriter.diagramId = this.#session.documentId;
      this.#draftWriter.schedule();
    }
    this.followAutosaveSetting();
    if (this.canAutosave) {
      this.#autosaveTimer.noteChange();
    }
  }

  /** The diagram's autosave interval in seconds (DM-05.6); null when autosave is off. */
  get autosaveSeconds(): number | null {
    return this.#session.autosaveSeconds;
  }

  /**
   * Server mode (DM-03.3, DM-05.6): sets the autosave timer to the diagram's `autosave_seconds`
   * once it changed (Diagram settings, undo, another diagram opened), so the change takes effect
   * at once: off drops a waiting autosave, a new interval restarts the longest wait, and turning
   * it on with unsaved changes starts the timing. Static mode keeps its File menu switch.
   */
  followAutosaveSetting(): void {
    if (!this.#isServerStorage) {
      return;
    }
    const autosaveSeconds = this.#session.autosaveSeconds;
    if (autosaveSeconds === this.#followedAutosaveSeconds) {
      return;
    }
    this.#followedAutosaveSeconds = autosaveSeconds;
    if (autosaveSeconds === null) {
      this.#autosaveTimer.cancel();
      return;
    }
    this.#autosaveTimer.setLongestWaitMilliseconds(
      autosaveSeconds * this.#autosaveSecondMilliseconds,
    );
    if (this.canAutosave && this.hasUnsavedChanges) {
      this.#autosaveTimer.noteChange();
    }
  }

  /**
   * Whether autosave may run now (PG-17.2, PG-17.4, SV-06.10, TM-03.4, TM-03.5, RT-07.1): it is on, the diagram is not live, is editable,
   * has been saved somewhere (a diagram from a link by its first Save), is open, nothing is being merged, and no file changed or revision conflict question is waiting.
   */
  get canAutosave(): boolean {
    return (
      this.#isAutosaveOn() &&
      !this.isLive &&
      this.#maySave &&
      !this.#session.isReadOnly &&
      this.savePlace !== null &&
      !(this.#isLinkDraft && this.savedAt === null) &&
      this.fileChangedQuestion === null &&
      this.#mergingSave === null &&
      this.conflictQuestion === null &&
      this.status === "ready"
    );
  }

  /** Whether the person may save, as far as this tab knows (TM-03.4, TM-03.5). */
  get #maySave(): boolean {
    return this.endedAccess === null && this.#isSavingAllowed();
  }

  /** Drops a waiting autosave: when Autosave is turned off, and when the editor closes. */
  stopAutosave(): void {
    this.#autosaveTimer.cancel();
  }

  /** The autosave timer's save: writes the diagram's changes without asking anything (PG-17.3). */
  async #autosave(): Promise<void> {
    if (!this.canAutosave || !this.hasUnsavedChanges) {
      return;
    }
    await this.#write({ isAutosave: true });
  }

  /**
   * Server mode, when the tab is being hidden (SV-06.9): autosaves at once when it may run and
   * there are unsaved changes, since a hidden tab may be closed or frozen before the timer fires.
   * Static mode leaves this to the timer, as before. Never two saves at once (the timer's rule).
   */
  saveWhenHidden(): Promise<void> {
    if (!this.#isServerStorage || !this.canAutosave || !this.hasUnsavedChanges) {
      return Promise.resolve();
    }
    return this.#autosaveTimer.saveNow();
  }

  /** Writes a waiting draft now, for example when the page is being hidden. */
  flushDraft(): Promise<void> {
    return this.#draftWriter.flush();
  }

  /** Call when the core crashed, before it restarts: remembers whether changes were unsaved. */
  noteCrash(): void {
    this.#wasDirtyAtCrash ||= this.#session.isDirty;
    this.#wasLiveAtCrash ||= this.isLive;
    this.#live?.leave();
  }

  /**
   * After the core restarted (CR-02.4): opens this visit's recovery draft when one was written
   * after the last open or save, otherwise the bytes last opened or saved. A draft's changes stay
   * unsaved; otherwise the unsaved state stays as it was. Changes in the last second before the
   * crash, not yet in a draft, are lost. A live diagram without a draft is loaded again, since the
   * bytes opened before are older than what the server has, and what waited is sent from its draft.
   */
  async reopenAfterCrash(): Promise<void> {
    this.#draftWriter.cancel();
    const diagramId = this.#lastKnownDiagramId;
    const knownBytes = this.#lastKnownBytes;
    const hadUnwrittenChanges = this.#hasUnwrittenChanges || this.#wasDirtyAtCrash;
    const writtenAt = this.#draftWriter.lastWrittenAt;
    let draft: RecoveryDraft | null = null;
    const isDraftNeeded = !this.#wasLiveAtCrash || this.#wasDirtyAtCrash;
    if (diagramId && isDraftNeeded && writtenAt && writtenAt > this.#lastKnownAt) {
      draft = await this.#recoveryDrafts
        .read(this.#draftWriter.lastWrittenId ?? diagramId)
        .catch(() => null);
    }
    await this.#open(async () => {
      const kept = draft?.kept;
      const isAnyKept = kept && (kept.changes.length > 0 || kept.unsentCode !== null);
      if (draft && kept && isAnyKept && kept.userId !== null && diagramId) {
        // The server gets what it did not have, and nothing of others is replaced.
        await this.#openStored(diagramId, { ...draft, kept: { ...kept, isSentByItself: true } });
        return;
      }
      if (draft) {
        await this.#openBytes(draft.bytes);
        this.#baseOfBrowserCopy = draft.base ?? this.#baseOfBrowserCopy;
        this.#hasUnwrittenChanges = true;
        if (kept) {
          this.#live?.followDraft(kept);
        }
        return;
      }
      if (this.#wasLiveAtCrash && diagramId) {
        await this.#openStored(diagramId);
        return;
      }
      if (!knownBytes) {
        throw new Error(messages.coreCrash.nothingToReopen);
      }
      await this.#openBytes(knownBytes);
      this.#hasUnwrittenChanges = hadUnwrittenChanges;
    });
    if (this.status === "ready") {
      this.#wasDirtyAtCrash = false;
      this.#wasLiveAtCrash = false;
    }
  }

  /** The core crashed too often to restart again: the editor shows its failure screen. */
  reportCoreStopped(): void {
    this.status = "failed";
    this.loadProblem = messages.coreCrash.stoppedTooOften;
  }

  /**
   * The open diagram's bytes with its unsaved changes, which stay unsaved (VH-05.4). A newer app's
   * file is read-only and cannot be serialized, so its bytes are the ones that were opened.
   * `waitsForCode: false` does not wait for what is still being typed in the code.
   */
  async readOpenDocument({ waitsForCode = true } = {}): Promise<ArrayBuffer> {
    return this.#session.isReadOnly && this.#lastKnownBytes
      ? this.#lastKnownBytes
      : this.#session.serialize({ markSaved: false, waitsForCode });
  }

  /**
   * Before the open diagram is moved to an account, or its page is left for signing in (PG-03): the
   * recovery draft holds what is not saved, also of a diagram never saved here. Fails when the
   * browser does not store it.
   */
  async keepUnsavedChanges(): Promise<void> {
    await this.stopWriting();
    const diagramId = this.#session.documentId;
    if (!diagramId || (!this.hasUnsavedChanges && this.savedAt !== null)) {
      return;
    }
    const base = this.#baseOfBrowserCopy;
    const isUnchanged = !this.hasUnsavedChanges;
    const bytes = await this.readOpenDocument();
    const writtenAt = this.#now();
    await this.#recoveryDrafts.write({
      diagramId,
      bytes,
      writtenAt,
      ...(base && { base }),
      ...(isUnchanged && { isUnchanged }),
    });
  }

  /**
   * Before the page is loaded again for a new version (PG-18.4): what is not saved is in the recovery
   * draft, which the next page offers, and a save that runs is over. A draft that is offered and not
   * answered stays as it is. Fails when the browser does not store it, and in a tab that gave editing
   * to another one (`isEditingHere`) when the diagram's one draft has that tab's changes.
   */
  async keepForReload({ isEditingHere }: { isEditingHere: boolean }): Promise<void> {
    if (this.status !== "ready" || (this.recoveryDraft !== null && !this.hasUnsavedChanges)) {
      return;
    }
    const diagramId = this.#session.documentId;
    if (!isEditingHere && diagramId !== null) {
      const draft = await this.#recoveryDrafts.read(diagramId);
      if (draft !== null && draft.writtenAt !== this.#draftWriter.lastWrittenAt) {
        if (!this.hasUnsavedChanges) {
          return;
        }
        throw new Error("The recovery draft has the changes of another tab.");
      }
    }
    await this.keepUnsavedChanges();
  }

  /**
   * Drops the autosave and the draft that wait, and resolves once nothing is being written, so
   * nothing of the diagram is stored after it is removed (PG-03.2).
   */
  async stopWriting(): Promise<void> {
    await this.#session.whenEditsSettle();
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    await this.#draftWriter.flush();
    await this.waitForSaves();
  }

  /** After `stopWriting`, when the diagram stays: its unsaved changes are kept as before. */
  resumeWriting(): void {
    if (this.hasUnsavedChanges) {
      this.noteChange();
    }
  }

  /**
   * Opens the recovered changes; they stay unsaved until Save. Those of a live diagram are sent to the
   * server instead, which "sent" tells.
   */
  async restoreRecoveryDraft(): Promise<"opened" | "sent"> {
    const draft = this.recoveryDraft;
    if (!draft) {
      return "opened";
    }
    if (draft.kept && this.#live?.sendKept()) {
      this.recoveryDraft = null;
      return "sent";
    }
    // The draft takes the place of what the server has, so it is saved whole and is live again then.
    this.#live?.leave();
    await this.#open(async () => {
      await this.#openBytes(draft.bytes);
      // Another tab may have saved since the draft was made from an older copy.
      this.#baseOfBrowserCopy = draft.base ?? this.#baseOfBrowserCopy;
      this.#hasUnwrittenChanges = !draft.isUnchanged;
      if (draft.kept) {
        this.#live?.followDraft(draft.kept);
      }
    });
    this.recoveryDraft = null;
    return "opened";
  }

  /**
   * Opens work that was never saved here from its recovery draft, without asking (PG-08.11). Says
   * "saved" when the diagram was saved meanwhile and "none" without a draft, and opens nothing then.
   */
  async openNeverSaved(diagramId: string): Promise<"opened" | "saved" | "none"> {
    if ((await this.#savedSummaryOf(diagramId)) !== null) {
      return "saved";
    }
    const draft = await this.#recoveryDrafts.read(diagramId).catch(() => null);
    if (draft === null) {
      return "none";
    }
    this.#isOpenedUnsaved = true;
    this.recoveryDraft = draft;
    await this.restoreRecoveryDraft();
    return "opened";
  }

  /** The open document while nothing in it was changed and it was never saved (PG-08.12), else null. */
  get untouchedDocument(): UntouchedDocument | null {
    const bytes = this.#lastKnownBytes;
    if (
      this.status !== "ready" ||
      !this.#isOpenedUnsaved ||
      this.savedAt !== null ||
      this.hasUnsavedChanges ||
      bytes === null
    ) {
      return null;
    }
    return { bytes, isLinkDraft: this.#isLinkDraft };
  }

  /**
   * Opens a document that was left untouched and never saved (PG-08.12), as it was handed over the
   * first time, with the link to its file. Opens nothing and answers false when the diagram was saved
   * meanwhile or has a draft with changes.
   */
  async openUntouched(diagramId: string, untouched: UntouchedDocument): Promise<boolean> {
    if ((await this.#savedSummaryOf(diagramId)) !== null) {
      return false;
    }
    const draft = await this.#recoveryDrafts.read(diagramId).catch(() => null);
    if (draft !== null && !draft.isUnchanged) {
      return false;
    }
    const link = await this.#fileLinks.read(diagramId).catch(() => null);
    await this.openFile(
      {
        name: link?.fileName ?? diagramFileName(diagramId),
        bytes: untouched.bytes,
        handle: link?.fileHandle ?? null,
        stamp: link?.stamp ?? null,
      },
      { isLinkDraft: untouched.isLinkDraft },
    );
    return true;
  }

  /**
   * Don't save for a diagram that was never saved (PG-08.11): its draft goes, so the start page does
   * not list what somebody did not want. The draft of a saved diagram stays, and is offered.
   */
  async dropNeverSaved(): Promise<void> {
    const diagramId = this.#session.documentId;
    if (diagramId === null || this.savePlace !== null) {
      return;
    }
    await this.stopWriting();
    this.recoveryDraft = null;
    await this.#removeDrafts(diagramId);
  }

  /**
   * Throws the recovered changes away. The offer hides once the draft is removed, so a reload
   * right after Discard does not offer it again.
   */
  async discardRecoveryDraft(): Promise<void> {
    const draft = this.recoveryDraft;
    if (draft) {
      this.#live?.dropKept();
      await this.#recoveryDrafts.remove(draft.diagramId).catch(() => undefined);
    }
    this.recoveryDraft = null;
    if (draft?.kept && this.#session.isDirty) {
      // The draft had what waits now too.
      this.noteChange();
    }
  }

  /**
   * Save (PG-08.1, PG-09.6, PG-11.3): writes the diagram to browser storage, and to its linked
   * file when it has one, or downloads it again while Download is its save place (D4). A diagram
   * never saved writes nothing and reports `never_saved`, so the editor opens Save as. A file
   * problem never stops the browser save: it is reported in the result, the changes stay unsaved
   * and the recovery draft stays (PG-09.9). A linked file changed on disk is merged before anything
   * is written, and the save goes on once what contradicts is answered (PG-19.2, PG-19.3); one that
   * cannot be merged stops the save and asks (PG-09.7), unless `isOverwriteAllowed` says the user
   * chose Overwrite. So is what another tab saved in this browser since (PG-19.6). While a revision conflict waits for its answer (SV-06.10), Save writes nothing and
   * shows the question again. In server mode (DM-03.1) Save always writes to the server, and sends
   * nothing when there are no unsaved changes. While the diagram is live (RT-07.1) it only waits
   * until the server has every change.
   */
  async save(options: { isOverwriteAllowed?: boolean } = {}): Promise<SaveResult> {
    if (this.#session.isReadOnly || !this.#maySave) {
      return { ok: false, reason: "read_only" };
    }
    if (this.savePlace === null) {
      return { ok: false, reason: "never_saved" };
    }
    if (this.#mergingSave !== null) {
      return this.#mergingSave;
    }
    if (this.conflictQuestion !== null) {
      this.isConflictDialogOpen = true;
      return { ok: false, reason: "storage", problem: "conflict" };
    }
    if (this.#live !== null && this.isLive) {
      const result = await this.#saveLive(this.#live);
      if (result !== null) {
        return result;
      }
    }
    if (this.#hasNothingToSaveOnServer) {
      return { ok: true, fileProblem: null };
    }
    return this.#write(options);
  }

  /**
   * Server mode (DM-03.7): one save at a time. Save, autosave and saving before leaving wait for
   * the save that runs, so the next one sends the revision the server answered and never gets a
   * 409 from this tab. Static mode writes at once, as before.
   */
  async #write(options: {
    isOverwriteAllowed?: boolean;
    isAutosave?: boolean;
  }): Promise<SaveResult> {
    if (!this.#isServerStorage) {
      const write = this.#writeNow(options);
      this.#saveQueue = Promise.allSettled([this.#saveQueue, write]).then(() => undefined);
      return write;
    }
    // The status reads "Saving..." from the click, also while this save waits its turn (DM-03.2).
    this.#unfinishedServerSaveCount += 1;
    this.isSaving = true;
    const previousSave = this.#saveQueue;
    let releaseQueue!: () => void;
    this.#saveQueue = new Promise<void>((resolve) => {
      releaseQueue = resolve;
    });
    try {
      await previousSave;
      // Checked again after waiting, as save() checks before: the save before may have sent
      // every change, or answered with a conflict.
      if (this.conflictQuestion !== null) {
        return { ok: false, reason: "storage", problem: "conflict" };
      }
      // The save before may have made it live, so what is left goes over the connection.
      if (this.#hasNothingToSaveOnServer || this.isLive) {
        return { ok: true, fileProblem: null };
      }
      if (!this.#maySave) {
        return { ok: false, reason: "read_only" };
      }
      if (options.isAutosave && !this.canAutosave) {
        return { ok: true, fileProblem: null };
      }
      return await this.#writeNow(options);
    } finally {
      this.#unfinishedServerSaveCount -= 1;
      if (this.#unfinishedServerSaveCount === 0) {
        this.isSaving = false;
      }
      releaseQueue();
    }
  }

  /** Resolves once every save started so far has answered (DM-03.6, DM-03.7, VH-01.2). */
  waitForSaves(): Promise<void> {
    return this.#saveQueue;
  }

  /**
   * Before a version is tagged (VH-01.2): waits for the save that runs and for edits on their way
   * to the core, then saves as Save does when anything is unsaved, or nothing is saved yet.
   */
  async saveForVersion(): Promise<SaveResult> {
    await this.#session.whenEditsSettle();
    await this.waitForSaves();
    const isSaved = this.savedAt !== null && !this.hasUnsavedChanges;
    if (isSaved && this.conflictQuestion === null && !this.#session.isReadOnly) {
      return { ok: true, fileProblem: null };
    }
    return this.save();
  }

  /**
   * Server mode: tagging answered 409, so the diagram was saved elsewhere. It asks the same
   * question as a save that found it (SV-06.10).
   */
  reportVersionConflict(error: unknown): void {
    this.#keepStorageProblem(error);
  }

  /**
   * Server mode with autosave on (DM-03.6), or while live (RT-07.1): leaving the editor inside the
   * app saves first. Leaving does not ask when this is true and the editor is not saving.
   */
  get savesBeforeLeaving(): boolean {
    return this.#isServerStorage && (this.canAutosave || (this.isLive && this.#maySave));
  }

  /**
   * Server mode with autosave on (DM-03.6): saves what is unsaved before the editor is left, after
   * the save that runs. True when nothing unsaved is left, false when the save failed or a
   * conflict question waits, so the editor asks Save, Don't save or Cancel. While live it waits
   * until the server has every change.
   */
  async saveBeforeLeaving(): Promise<boolean> {
    if (this.#live !== null && this.isLive && (await this.#saveLive(this.#live)) !== null) {
      return !this.hasUnsavedChanges;
    }
    this.#autosaveTimer.cancel();
    await this.#session.whenEditsSettle();
    await this.waitForSaves();
    if (this.hasUnsavedChanges) {
      await this.#write({ isAutosave: true });
    }
    return !this.hasUnsavedChanges;
  }

  /**
   * Writes the diagram to its save place; Save, Save as and autosave share it. An autosave never
   * asks for permission (PG-17.3), never asks about or merges what changed elsewhere (PG-19.7) and never
   * downloads (D4): the file it cannot write then waits for Save, while browser storage is still written.
   */
  async #writeNow(options: {
    isOverwriteAllowed?: boolean;
    isAutosave?: boolean;
  }): Promise<SaveResult> {
    const link = this.link;
    const isAutosave = options.isAutosave === true;
    const isOverwriteAllowed = options.isOverwriteAllowed === true;
    // PG-09.9: the browser shows its permission prompt only during the click, so Save asks first;
    // autosave runs outside a click and only checks (PG-17.3).
    let mayWriteFile = false;
    if (link) {
      mayWriteFile = isAutosave ? await hasWritePermission(link) : await askWritePermission(link);
    }
    if (isAutosave) {
      this.isWaitingForFilePermission = link !== null && !mayWriteFile;
    }
    const plan = { mayWriteFile, isOverwriteAllowed };
    if (isAutosave) {
      const written = await this.#writeDocument({ ...plan, isAutosave });
      return written ?? this.#leftToSave();
    }
    await this.#documentWrite;
    // Before anything is written, so that Cancel leaves every place as it was.
    if ((await this.#findChangeElsewhere(plan)) === null) {
      const written = await this.#writeDocument({ ...plan, isAutosave });
      if (written !== null) {
        return written;
      }
    }
    return this.#mergeAndWrite(plan);
  }

  /** Something changed elsewhere, and only a Save takes it. */
  #leftToSave(): SaveResult {
    return { ok: false, reason: "file_changed", fileName: this.#linkedPath };
  }

  /**
   * What another tab saved in this browser since this one opened or saved the diagram (PG-19.6), with a
   * new name from the diagram list. Null
   * in server mode, whose revisions tell it.
   */
  async #findNewerBrowserCopy(): Promise<NewerBrowserCopy | null> {
    const diagramId = this.#session.documentId;
    if (this.#isServerStorage || diagramId === null) {
      return null;
    }
    const base = this.#baseOfBrowserCopy;
    const found = await findNewerBrowserCopy(
      { storage: this.#storage, fileLinks: this.#fileLinks },
      diagramId,
      base ?? { savedAt: this.savedAt },
    );
    if (found === null) {
      return null;
    }
    const knownBytes = [base?.bytes, this.#lastKnownBytes];
    if (knownBytes.some((bytes) => bytes && haveSameBytes(bytes, found.copy.bytes))) {
      // As with a draft that was written just before this diagram was saved: nothing is new in it.
      this.#baseOfBrowserCopy = found.copy;
      return null;
    }
    return found;
  }

  /** The next place to merge: the browser's copy first, since it can have the file's changes already. */
  async #findChangeElsewhere({
    mayWriteFile,
    isOverwriteAllowed,
  }: {
    mayWriteFile: boolean;
    isOverwriteAllowed: boolean;
  }): Promise<ChangeElsewhere | null> {
    const found = await this.#findNewerBrowserCopy();
    if (found !== null) {
      return { place: "other_tab", found };
    }
    const link = this.link;
    if (link === null || !mayWriteFile || isOverwriteAllowed) {
      return null;
    }
    // A missing file goes on to the write, which reports it as file_missing.
    const stamp = await this.#changedStampOf(link);
    return stamp && { place: "file", link, stamp };
  }

  /**
   * Save when another tab or the linked file has changes that are not here (PG-19): they go into the open
   * diagram, which is then written. One at a time.
   */
  #mergeAndWrite(plan: {
    mayWriteFile: boolean;
    isOverwriteAllowed: boolean;
  }): Promise<SaveResult> {
    return this.#mergeOnce(async (merge) => {
      for (;;) {
        const taken = await this.#takeChanges(plan, merge);
        const merged = await this.#mergedChanges(merge, taken);
        const result =
          taken.result ??
          (await this.#writeDocument({
            mayWriteFile: taken.mayWriteFile,
            isOverwriteAllowed: taken.isOverwriteAllowed,
            isAutosave: false,
          }));
        if (result === null) {
          // A place changed once more before it was written, so that is merged too.
          this.isSaving = true;
          continue;
        }
        if (merged === null) {
          return result;
        }
        this.#onMerged?.(merged);
        return result.ok ? { ...result, isMerged: true } : result;
      }
    });
  }

  /**
   * Before File > Lock diagram (PG-19.8): takes what changed elsewhere into the open diagram, since a
   * locked one takes nothing, and writes nothing yet. `refused` is null when the diagram can be locked,
   * otherwise why not, as Save says it; `merged` is for the message. Called in the click, as Save is.
   */
  async mergeBeforeLock(): Promise<{ refused: SaveResult | null; merged: MergedChanges | null }> {
    const nothing = { refused: null, merged: null };
    if (this.#isServerStorage || this.#session.isReadOnly || this.savePlace === null) {
      return nothing;
    }
    const plan = {
      mayWriteFile: this.link !== null && (await askWritePermission(this.link)),
      isOverwriteAllowed: false,
    };
    await this.#documentWrite;
    if (this.#mergingSave === null && (await this.#findChangeElsewhere(plan)) === null) {
      return nothing;
    }
    let merged: MergedChanges | null = null;
    const result = await this.#mergeOnce(async (merge) => {
      const taken = await this.#takeChanges(plan, merge);
      merged = await this.#mergedChanges(merge, taken);
      return taken.result ?? { ok: true, fileProblem: null };
    });
    return { refused: result.ok ? null : result, merged };
  }

  /** Resolves once what is being merged is in the diagram or was given up, with its save. */
  async whenMerged(): Promise<void> {
    await this.#mergingSave;
  }

  #mergeOnce(run: (merge: FileMerge | null) => Promise<SaveResult>): Promise<SaveResult> {
    this.#mergingSave ??= (async () => {
      this.isSaving = true;
      try {
        return await run(await this.#createFileMerge());
      } finally {
        this.#mergingSave = null;
        this.#permissionOnAnswer = null;
        this.isSaving = false;
        // An autosave that came meanwhile was dropped.
        if (this.canAutosave && this.hasUnsavedChanges) {
          this.#autosaveTimer.noteChange();
        }
      }
    })();
    return this.#mergingSave;
  }

  /** Merges one place after the other until none has anything new, or the person stops it. */
  async #takeChanges(
    plan: { mayWriteFile: boolean; isOverwriteAllowed: boolean },
    merge: FileMerge | null,
  ): Promise<TakenChanges> {
    let { mayWriteFile, isOverwriteAllowed } = plan;
    try {
      for (;;) {
        const change = await this.#findChangeElsewhere({
          mayWriteFile: plan.mayWriteFile,
          isOverwriteAllowed,
        });
        if (change === null) {
          return { result: null, mayWriteFile, isOverwriteAllowed };
        }
        const taken =
          change.place === "file"
            ? await this.#takeFileChanges(change, merge)
            : await this.#takeOtherTabsChanges(change.found, merge);
        mayWriteFile = (await this.#permissionOnAnswer) ?? mayWriteFile;
        if (taken.outcome === "merged") {
          continue;
        }
        if (taken.outcome === "overwrite") {
          if (change.place === "file") {
            isOverwriteAllowed = true;
          } else {
            this.#baseOfBrowserCopy = change.found.copy;
          }
          continue;
        }
        const result = this.#leftToSave();
        if (taken.outcome === "refused") {
          this.#askWhichVersion(change, taken.refusal);
        }
        if (taken.outcome === "open_file_version") {
          await (change.place === "file" ? this.openFileVersion() : this.openOtherTabsVersion());
          return { result, mayWriteFile, isOverwriteAllowed, isVersionOpened: true };
        }
        return { result, mayWriteFile, isOverwriteAllowed };
      }
    } catch (error) {
      const result = {
        ok: false,
        reason: "not_merged",
        message: (error as Error).message,
      } as const;
      return { result, mayWriteFile, isOverwriteAllowed };
    }
  }

  /** The old choice, where nothing can be merged (PG-19.8). */
  #askWhichVersion(change: ChangeElsewhere, refusal: MergeRefusal | null): void {
    const isOtherTab = change.place === "other_tab";
    this.#askedBrowserCopy = isOtherTab ? change.found.copy : null;
    this.fileChangedQuestion = {
      fileName: this.#linkedPath,
      ...(refusal && { refusal }),
      ...(isOtherTab && { place: "other_tab" as const }),
    };
    // Nothing was written: the recovery draft keeps the work.
    this.#hasUnwrittenChanges = true;
  }

  /**
   * What came in, for the message: also after a merge whose next one was cancelled, since it is in the
   * diagram all the same. Null when nothing did, and when another version was opened in its place.
   */
  async #mergedChanges(
    merge: FileMerge | null,
    { isVersionOpened }: TakenChanges,
  ): Promise<MergedChanges | null> {
    const openBytes = this.#lastKnownBytes;
    return merge === null || openBytes === null || isVersionOpened
      ? null
      : merge.mergedChanges(openBytes);
  }

  /** Null when the merge does not load, as without a network before the app has loaded it. */
  async #createFileMerge(): Promise<FileMerge | null> {
    try {
      const loaded = await this.#loadFileMerge?.();
      if (!loaded) {
        return null;
      }
      return new loaded.FileMerge({
        session: this.#session,
        onQuestion: (question) => {
          this.mergeQuestion = question;
          this.isSaving = question === null;
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Takes what another tab saved into the open diagram (PG-19.6). From then on that copy is the base, and
   * so is what the other tab last met in the linked file, whose changes the copy has.
   */
  async #takeOtherTabsChanges(
    { copy, link: linkOfOtherTab }: NewerBrowserCopy,
    merge: FileMerge | null,
  ): Promise<FileMergeOutcome> {
    const base = this.#baseOfBrowserCopy;
    if (merge === null || base === null) {
      return { outcome: "refused", refusal: null };
    }
    const source: MergeSource = { place: "other_tab", name: messages.changedInOtherTab.name };
    const outcome = await merge.start(source, base.bytes, copy.bytes);
    if (outcome.outcome !== "merged") {
      return outcome;
    }
    await this.#rememberMergedDocument();
    this.#baseOfBrowserCopy = copy;
    this.#settleChangedPlace("other_tab");
    const link = this.link;
    const later = link && (await laterMeetingWithFile(this.#fileLinks, link, linkOfOtherTab));
    if (later && this.link === link) {
      this.link = later.link;
      this.#baseOfLinkedFile = later.base;
      this.#metFileToKeep = null;
    }
    return outcome;
  }

  /**
   * Takes what the changed file has now into the open diagram. From then on the file's bytes are the
   * base, also when the write fails (D6), and what was opened before would be too old after a crash.
   */
  async #takeFileChanges(
    { link, stamp }: { link: FileLink; stamp: FileStamp },
    merge: FileMerge | null,
  ): Promise<FileMergeOutcome> {
    this.#toldFileStamp = stamp;
    const base = this.#baseOfLinkedFile;
    if (merge === null || base === null) {
      return { outcome: "refused", refusal: null };
    }
    let file: { bytes: ArrayBuffer; stamp: FileStamp };
    try {
      // The browser refuses a file that is written while it is read, so once more.
      file = await readLinkedFile(link.fileHandle).catch(() => readLinkedFile(link.fileHandle));
    } catch {
      return { outcome: "refused", refusal: "unreadable" };
    }
    const copy = this.#baseOfBrowserCopy?.bytes;
    // Only touched, or what another tab wrote there and in the browser, which is merged by now.
    const isHereAlready =
      haveSameBytes(base, file.bytes) || (copy !== undefined && haveSameBytes(copy, file.bytes));
    if (!isHereAlready) {
      const source: MergeSource = { place: "file", name: this.#linkedPathOf(link) };
      const outcome = await merge.start(source, base, file.bytes);
      if (outcome.outcome !== "merged") {
        return outcome;
      }
      await this.#rememberMergedDocument();
    }
    this.link = { ...link, stamp: file.stamp };
    this.#baseOfLinkedFile = file.bytes;
    this.#metFileToKeep = file;
    this.#settleChangedPlace("file");
    return { outcome: "merged" };
  }

  /** Before the base moves on: when the core stops here, the old base merges the same changes once more. */
  async #rememberMergedDocument(): Promise<void> {
    const mergedBytes = await this.#session.serialize({ markSaved: false });
    this.#rememberBytes(mergedBytes, this.#session.documentId);
  }

  #settleChangedPlace(place: ChangedPlace): void {
    if (this.#changedPlace === place) {
      this.#changedPlace = null;
    }
  }

  /**
   * The answer to the merge question (PG-19.3). Called in the click, since the browser may have to ask
   * for the file's permission again after a dialog that was open for long.
   */
  answerMerge(answer: MergeAnswer): void {
    const { mergeQuestion: question, link } = this;
    if (question === null) {
      return;
    }
    if (link !== null && (answer === "merge" || answer === "overwrite")) {
      this.#permissionOnAnswer = askWritePermission(link);
    }
    question.answer(answer);
  }

  /**
   * Writes the open diagram to browser storage and to its linked file, or downloads it: one write after
   * the other. Each place is looked at once more right before. Null when one has changed since, and
   * then it is not written; an autosave still writes the browser when only the file changed.
   */
  #writeDocument(plan: {
    mayWriteFile: boolean;
    isOverwriteAllowed: boolean;
    isAutosave: boolean;
  }): Promise<SaveResult | null> {
    this.isSaving = true;
    const link = this.link;
    const write = this.#documentWrite.then(() => {
      // The write before this one has moved the link's stamp on.
      const isSameLink = this.link?.fileHandle === link?.fileHandle;
      return this.#writeDocumentNow({ ...plan, link: isSameLink ? this.link : link });
    });
    this.#documentWrite = write.then(
      () => undefined,
      () => undefined,
    );
    return write;
  }

  async #writeDocumentNow({
    link,
    mayWriteFile,
    isOverwriteAllowed,
    isAutosave,
  }: {
    link: FileLink | null;
    mayWriteFile: boolean;
    isOverwriteAllowed: boolean;
    isAutosave: boolean;
  }): Promise<SaveResult | null> {
    this.isSaving = true;
    try {
      if (isAutosave && (await this.#findNewerBrowserCopy()) !== null) {
        this.#changedPlace = "other_tab";
        return null;
      }
      const bytes = await this.#session.serialize();
      const summary = await this.#summary(this.#now());
      if ((await this.#findNewerBrowserCopy()) !== null) {
        this.#hasUnwrittenChanges = true;
        if (isAutosave) {
          this.#changedPlace = "other_tab";
        }
        return null;
      }
      try {
        await this.#storage.save(summary.id, bytes, summary);
      } catch (error) {
        this.#hasUnwrittenChanges = true;
        const problem = this.#keepStorageProblem(error);
        if (!link && this.downloadFileName !== null && !isAutosave) {
          this.#files.download(bytes, this.downloadFileName);
          return {
            ok: false,
            reason: "storage",
            problem,
            downloadedAs: this.downloadFileName,
          };
        }
        return { ok: false, reason: "storage", problem };
      }
      this.#clearStorageProblem();
      this.savedAt = summary.savedAt;
      this.#keepBaseOfBrowserCopy(summary, bytes);
      this.#settleChangedPlace("other_tab");
      if (this.#isServerStorage) {
        this.#tellServerSaved(summary.id);
      }
      // PG-08.8: the first browser save of the page asks the browser to keep the app's storage.
      void this.#persistence?.askOnce();
      let fileProblem: LinkedFileProblem | null = null;
      // A file changed on disk stays as it is (PG-17.4), so the changes are not in it yet.
      const changedStamp =
        link && mayWriteFile && !isOverwriteAllowed ? await this.#changedStampOf(link) : null;
      const isFileChangedOnDisk = changedStamp !== null;
      if (link && !isFileChangedOnDisk) {
        fileProblem = mayWriteFile ? await this.#writeLinkedFile(link, bytes) : "permission_denied";
      } else if (!link && this.downloadFileName !== null && !isAutosave) {
        this.#files.download(bytes, this.downloadFileName);
      }
      if (link && this.#metFileToKeep !== null) {
        // The browser has the merged diagram now, and the file could not be written.
        const { stamp, bytes: mergedBytes } = this.#metFileToKeep;
        await this.#keepMetFile(link, stamp, mergedBytes);
      }
      this.#hasUnwrittenChanges = fileProblem !== null || isFileChangedOnDisk;
      this.#rememberBytes(bytes, summary.id);
      if (link && changedStamp !== null) {
        if (!isAutosave) {
          return null;
        }
        this.#tellFileChanged(link, changedStamp, "autosave");
      }
      if (fileProblem === null && !isFileChangedOnDisk) {
        // Every change is in browser storage and the file: the draft is no longer needed.
        this.#draftWriter.cancel();
        this.recoveryDraft = null;
        await this.#removeDrafts(summary.id);
      }
      if (this.#loadLive !== null) {
        await this.#goLive(summary.id);
      }
      return { ok: true, fileProblem };
    } finally {
      // Server mode: a save waiting its turn keeps the status at "Saving..." (DM-03.7).
      this.isSaving = this.#unfinishedServerSaveCount > 1;
    }
  }

  /** Runs `afterServerSave`; anything it throws is dropped, so the save stays saved (DM-01.6). */
  #tellServerSaved(diagramId: string): void {
    try {
      this.#afterServerSave?.(diagramId);
    } catch {
      // The thumbnail is extra: a failure never reaches the save status.
    }
  }

  /**
   * Keeps why a save failed. In server mode (SV-06.10, SV-06.11) a revision conflict asks Reload or
   * Save as a copy and pauses autosave; any other failure keeps the server's message and, while
   * autosave may run, tries again after the timer's longest wait even when nothing else changes.
   * Returns the problem.
   */
  #keepStorageProblem(error: unknown): StorageProblem {
    const problem = storageProblemOf(error);
    this.storageProblem = problem;
    this.#storageProblemMessage =
      this.#isServerStorage &&
      (problem === "failed" || problem === "exists") &&
      error instanceof Error &&
      error.message
        ? error.message
        : null;
    if (!this.#isServerStorage) {
      return problem;
    }
    if (problem === "conflict") {
      const storedRevision = error instanceof StorageError ? error.storedRevision : null;
      this.conflictQuestion = { storedRevision };
      this.isConflictDialogOpen = true;
      this.#autosaveTimer.cancel();
    } else if (isLevelTooLow(error)) {
      this.endAccess("lowered");
    } else if (problem === "not_found") {
      this.endAccess("gone");
    } else if (this.canAutosave) {
      this.followAutosaveSetting();
      this.#autosaveTimer.retryLater();
    }
    return problem;
  }

  /**
   * Server mode (TM-03.5): the person may not change the diagram any more, so nothing else is sent.
   * What is on screen is written to the recovery draft at once: a save that went well just before may
   * have dropped the draft that held the last changes.
   */
  endAccess(endedAccess: EndedAccess): void {
    this.endedAccess = endedAccess;
    this.#autosaveTimer.cancel();
    if (this.hasUnsavedChanges && this.#session.documentId) {
      this.#draftWriter.diagramId = this.#session.documentId;
      this.#draftWriter.schedule();
      void this.#draftWriter.flush();
    }
    this.#onAccessEnded?.(endedAccess);
  }

  /**
   * The person may do again what the server says: the diagram was opened from it again, or the live
   * connection told their level (RT-04.3).
   */
  regainAccess(): void {
    if (this.endedAccess !== null) {
      this.endedAccess = null;
      this.#clearStorageProblem();
    }
  }

  #clearStorageProblem(): void {
    this.storageProblem = null;
    this.#storageProblemMessage = null;
  }

  /** Closes the conflict dialog without an answer: the question waits (SV-06.10). */
  closeConflictDialog(): void {
    this.isConflictDialogOpen = false;
  }

  /**
   * Reload in the conflict question (SV-06.10): opens the version the server holds, with its
   * revision, and drops this tab's changes and their recovery draft once it opened. A reload that
   * fails shows the editor's failure screen and keeps the draft, so the changes are offered when
   * the diagram opens again.
   */
  async reloadStoredVersion(): Promise<void> {
    const diagramId = this.#session.documentId;
    this.conflictQuestion = null;
    this.isConflictDialogOpen = false;
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    if (!diagramId) {
      return;
    }
    await this.#open(async () => {
      await this.#openStored(diagramId, null);
      const summary = await this.#savedSummaryOf(diagramId);
      this.savedAt = summary?.savedAt ?? this.#storage.savedAtOf?.(diagramId) ?? null;
    });
    if (this.status !== "ready") {
      return;
    }
    this.#clearStorageProblem();
    this.recoveryDraft = null;
    await this.#removeDrafts(diagramId);
  }

  /**
   * Save as a copy in the conflict question (SV-06.10) or after access ended (TM-03.5), once the copy is saved: this tab's changes
   * live on in the copy, so the question, autosave and the recovery draft of this diagram are
   * dropped, and the editor opens the copy without asking about leaving unsaved changes. The saved
   * diagram keeps the other tab's version.
   */
  async dropChangesKeptInCopy(): Promise<void> {
    const diagramId = this.#session.documentId;
    this.conflictQuestion = null;
    this.isConflictDialogOpen = false;
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    this.#clearStorageProblem();
    this.recoveryDraft = null;
    if (diagramId) {
      await this.#removeDrafts(diagramId);
    }
  }

  /**
   * Overwrite in the file changed question (PG-09.7): saves without checking the file again. Where it was
   * about another tab's version, that one is replaced, and the file is still looked at.
   */
  async overwriteChangedFile(): Promise<SaveResult> {
    const askedCopy = this.#askedBrowserCopy;
    this.cancelFileChanged();
    if (askedCopy !== null) {
      this.#baseOfBrowserCopy = askedCopy;
    }
    return this.save({ isOverwriteAllowed: askedCopy === null });
  }

  /**
   * Open the other tab's version (PG-19.6): the diagram as it is in this browser, in place of this tab's
   * changes and their recovery draft.
   */
  async openOtherTabsVersion(): Promise<void> {
    const diagramId = this.#session.documentId;
    this.cancelFileChanged();
    if (diagramId === null) {
      return;
    }
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    await this.openSaved(diagramId);
    if (this.status === "ready") {
      this.recoveryDraft = null;
      await this.#removeDrafts(diagramId);
    }
  }

  /**
   * After Edit here in a tab that keeps its unsaved changes (PG-19.6): they are in the recovery draft
   * again, which the other tab may have replaced, and the status says when that tab has saved.
   */
  async keepEditing(): Promise<void> {
    this.noteChange();
    if ((await this.#findNewerBrowserCopy()) !== null) {
      this.#changedPlace = "other_tab";
    }
  }

  /**
   * Open the file's version in the file changed question (PG-09.7): shows the diagram from the
   * file and keeps it in browser storage too, so the file and the browser hold the same version
   * and nothing is unsaved, as on the design preview.
   */
  async openFileVersion(): Promise<void> {
    this.cancelFileChanged();
    const link = this.link;
    if (!link) {
      return;
    }
    const fileVersion: { bytes: ArrayBuffer | null; stamp: FileStamp | null } = {
      bytes: null,
      stamp: null,
    };
    await this.#open(async () => {
      const { bytes, stamp } = await readLinkedFile(link.fileHandle);
      await this.#openBytes(bytes);
      fileVersion.bytes = bytes;
      fileVersion.stamp = stamp;
    });
    const { bytes, stamp } = fileVersion;
    if (bytes === null || stamp === null || this.status !== "ready") {
      return;
    }
    await this.#keepMetFile(link, stamp, bytes);
    const summary = await this.#summary(this.#now());
    if ((await this.#findNewerBrowserCopy()) !== null) {
      // Another tab saved meanwhile: the next Save merges that.
      this.#hasUnwrittenChanges = true;
      this.#changedPlace = "other_tab";
      return;
    }
    try {
      await this.#storage.save(summary.id, bytes, summary);
    } catch (error) {
      // Browser storage still holds the older version: the next Save writes it.
      this.#hasUnwrittenChanges = true;
      this.#keepStorageProblem(error);
      return;
    }
    this.#clearStorageProblem();
    this.savedAt = summary.savedAt;
    this.#keepBaseOfBrowserCopy(summary, bytes);
    this.#draftWriter.cancel();
    this.recoveryDraft = null;
    await this.#recoveryDrafts.remove(summary.id).catch(() => undefined);
  }

  /**
   * After the diagram was opened from the list, which shows this browser's copy: tells when the
   * linked file changed on disk since the app last read or wrote it. It never asks for permission,
   * so without it nothing is said.
   */
  async tellWhenFileChanged(): Promise<void> {
    const link = this.link;
    if (!link || this.status !== "ready" || this.#session.isReadOnly) {
      return;
    }
    if (!(await hasReadPermission(link))) {
      return;
    }
    const changedStamp = await this.#changedStampOf(link);
    // The diagram may have been saved or unlinked meanwhile.
    if (changedStamp !== null && this.link === link) {
      this.#tellFileChanged(link, changedStamp, "opening");
    }
  }

  /** The notice's Decide: asks what Save asks (PG-09.7), when the file still differs. */
  async askAboutChangedFile(): Promise<void> {
    const link = this.link;
    if (link && (await this.#changedStampOf(link)) !== null) {
      this.fileChangedQuestion = { fileName: this.#linkedPathOf(link) };
    }
  }

  /**
   * Whether this browser may hold changes that are not in the linked file, so that opening the
   * file's version would drop them: unsaved ones, a draft that waits, or a save in the browser
   * after the file was last read or written.
   */
  get hasChangesMissingFromFile(): boolean {
    const stamp = this.link?.stamp ?? null;
    return (
      this.hasUnsavedChanges ||
      this.recoveryDraft !== null ||
      stamp === null ||
      (this.savedAt !== null && Date.parse(this.savedAt) > stamp.lastModified)
    );
  }

  /** The linked file's stamp on disk when it changed since the app last read or wrote it. */
  async #changedStampOf(link: FileLink): Promise<FileStamp | null> {
    if (!link.stamp) {
      return null;
    }
    const currentStamp = await readFileStamp(link.fileHandle).catch(() => null);
    return currentStamp !== null && !isSameStamp(currentStamp, link.stamp) ? currentStamp : null;
  }

  #tellFileChanged(
    link: FileLink,
    changedStamp: FileStamp,
    foundBy: FileChangedNotice["foundBy"],
  ): void {
    const canMerge = this.#canMergeFile;
    if (canMerge) {
      this.#changedPlace = "file";
    }
    if (this.#toldFileStamp !== null && isSameStamp(this.#toldFileStamp, changedStamp)) {
      return;
    }
    this.#toldFileStamp = changedStamp;
    this.#onFileChanged?.({
      foundBy,
      fileName: this.#linkedPathOf(link),
      ...(canMerge && { canMerge }),
    });
  }

  /** Whether Save can merge the changed file, as far as is known without reading it. */
  get #canMergeFile(): boolean {
    return (
      this.#loadFileMerge !== null &&
      this.#baseOfLinkedFile !== null &&
      !this.#session.isDiagramLocked &&
      this.#session.can("merge.apply")
    );
  }

  /** The linked file's path; empty without one. */
  get #linkedPath(): string {
    return this.link === null ? "" : this.#linkedPathOf(this.link);
  }

  #linkedPathOf(link: FileLink): string {
    return linkedFilePath({
      folderName: link.folderHandle?.name ?? null,
      fileName: link.fileName,
    });
  }

  /** Cancel in the file changed question (PG-09.7): nothing is written. */
  cancelFileChanged(): void {
    this.fileChangedQuestion = null;
    this.#askedBrowserCopy = null;
  }

  /**
   * File > Unlink file (PG-09.8): Save stops writing to the file, which stays on disk. Returns the
   * linked path for the message, or null when the diagram had no link.
   */
  async unlinkFile(): Promise<string | null> {
    const link = this.link;
    const linkedFile = this.linkedFile;
    if (!link || !linkedFile) {
      return null;
    }
    await this.#dropLink();
    return linkedFilePath(linkedFile);
  }

  /**
   * Save as (PG-11.1, PG-11.2, D4, D9): the chosen place becomes the diagram's save place. This
   * device asks for a folder first (the dialog's Save click is the gesture the browser needs), then
   * asks Replace when the name is already there; Browser drops the link; Download drops the link
   * and downloads the file now and on every Save. "cancelled" leaves everything as it was.
   */
  async saveAs(choice: SaveAsChoice): Promise<SaveAsOutcome> {
    if (this.#session.isReadOnly) {
      return { outcome: "saved", result: { ok: false, reason: "read_only" } };
    }
    if (choice.place === "device") {
      const folder = await this.#files.chooseFolder();
      if (folder === null) {
        return { outcome: "cancelled" };
      }
      const fileName = diagramFileName(choice.fileName);
      if (await hasFileNamed(folder, fileName)) {
        this.#choiceToReplace = { folder, fileName };
        this.replaceQuestion = { fileName, folderName: folder.name };
        return { outcome: "asking" };
      }
      return this.#linkToFolder(folder, fileName);
    }
    await this.#dropLink();
    this.downloadFileName = choice.place === "download" ? diagramFileName(choice.fileName) : null;
    return { outcome: "saved", result: await this.#write({}) };
  }

  /** Replace in the question (D9): the kept Save as choice writes over the file in the folder. */
  async replaceFile(): Promise<SaveAsOutcome> {
    const waiting = this.#choiceToReplace;
    this.#choiceToReplace = null;
    this.replaceQuestion = null;
    if (waiting === null) {
      return { outcome: "cancelled" };
    }
    return this.#linkToFolder(waiting.folder, waiting.fileName);
  }

  /** Cancel in the Replace question: nothing changes and Save as stays open. */
  cancelReplace(): void {
    this.#choiceToReplace = null;
    this.replaceQuestion = null;
  }

  /** Links the diagram to the named file in the folder and saves it there (D9). */
  async #linkToFolder(folder: FileSystemDirectoryHandle, fileName: string): Promise<SaveAsOutcome> {
    const fileHandle = await folder.getFileHandle(fileName, { create: true });
    const diagramId = this.#session.documentId ?? "";
    const link = { diagramId, fileHandle, folderHandle: folder, fileName, stamp: null };
    await this.#keepLink(link, null);
    this.downloadFileName = null;
    // The file is new or the user chose Replace, so nothing on disk is checked first.
    return { outcome: "saved", result: await this.#write({ isOverwriteAllowed: true }) };
  }

  /** Save stops writing the linked file, which stays on disk, and what was last in it is forgotten. */
  async #dropLink(): Promise<void> {
    const link = this.link;
    if (!link) {
      return;
    }
    this.link = null;
    this.#baseOfLinkedFile = null;
    this.#metFileToKeep = null;
    this.#settleChangedPlace("file");
    await this.#fileLinks.remove(link.diagramId).catch(() => undefined);
  }

  /** Renames the diagram through the core, as one undo step; the change is unsaved until Save. */
  async rename(diagramName: string): Promise<void> {
    const trimmedName = diagramName.trim();
    if (trimmedName === "" || trimmedName === this.diagramName) {
      return;
    }
    await this.#session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: trimmedName } },
    ]);
  }

  /**
   * The Diagram settings dialog's values (DM-05.1): the name, description and every setting, read
   * from the document as it is now (unsaved changes too) without marking it saved.
   */
  async readSettingsValues(): Promise<DiagramSettingsValues> {
    const bytes = await this.#session.serialize({ markSaved: false });
    const read = readDiagramFile(bytes);
    if (!read.ok) {
      throw new Error(read.problem.message);
    }
    return settingsValuesOf(read.diagram, (columnType) => typeText(columnType));
  }

  /**
   * Applies the Diagram settings dialog as one undo step (DM-05.2): only the fields that changed
   * between the values it opened with and the chosen ones, autosave only on the server (DM-05.6).
   * Does nothing when none changed. Autosave follows the new setting at once.
   */
  async applySettings(before: DiagramSettingsValues, after: DiagramSettingsValues): Promise<void> {
    const catalog =
      after.defaultColumnType.trim() === before.defaultColumnType.trim()
        ? null
        : await this.#session
            .typeCatalog(this.#session.dialect as Dialect)
            .catch((): TypeCatalog | null => null);
    const changes = settingsChangesOf(
      before,
      after,
      (columnTypeText) => parseTypeText(columnTypeText, catalog),
      this.#isServerStorage,
    );
    const operations = settingsOperationsOf(changes);
    if (operations.length === 0) {
      return;
    }
    await this.#session.apply(messages.diagramSettings.settingsLabel, operations);
    this.followAutosaveSetting();
  }

  /** Writes the linked file and keeps its new stamp; the problem when it was not written. */
  async #writeLinkedFile(link: FileLink, bytes: ArrayBuffer): Promise<LinkedFileProblem | null> {
    try {
      const stamp = await writeLinkedFile(link.fileHandle, bytes);
      this.isWaitingForFilePermission = false;
      await this.#keepMetFile(link, stamp, bytes);
      return null;
    } catch (error) {
      return linkedFileProblemOf(error);
    }
  }

  /** After the linked file was read or written: its new stamp, and the bytes it has now (PG-19.1). */
  async #keepMetFile(link: FileLink, stamp: FileStamp, bytes: ArrayBuffer): Promise<void> {
    this.link = { ...link, stamp };
    this.#baseOfLinkedFile = bytes;
    this.#metFileToKeep = null;
    this.#settleChangedPlace("file");
    await this.#fileLinks.keepBase(link.diagramId, stamp, bytes).catch(() => undefined);
  }

  /**
   * Links the diagram to the file and keeps the link in browser storage (PG-09.5), with what the file
   * had at the link's stamp.
   */
  async #keepLink(link: FileLink, baseBytes: ArrayBuffer | null): Promise<void> {
    this.link = link;
    this.#baseOfLinkedFile = link.stamp && baseBytes;
    this.#metFileToKeep = null;
    this.#toldFileStamp = null;
    this.#settleChangedPlace("file");
    // Blocked storage keeps the link for this visit only.
    await this.#fileLinks.write(link, baseBytes).catch(() => undefined);
  }

  async #open(load: () => Promise<void>): Promise<void> {
    this.status = "loading";
    this.loadProblem = null;
    this.#changedPlace = null;
    try {
      await load();
      this.status = "ready";
    } catch (error) {
      if (error instanceof StorageError && error.problem === "not_found") {
        this.status = "not_found";
        return;
      }
      this.status = "failed";
      // Core refusals (CoreRequestError) and storage errors both carry a sentence for the user.
      this.loadProblem = error instanceof Error ? error.message : String(error);
    }
  }

  async #openBytes(bytes: ArrayBuffer, diagramName?: string): Promise<void> {
    await this.#session.open(bytes, undefined, diagramName);
    this.#hasUnwrittenChanges = false;
    // An imported file becomes a new diagram with a new id: keep the diagram, not the file's text.
    const knownBytes =
      diagramName === undefined ? bytes : await this.#session.serialize({ markSaved: false });
    this.#rememberBytes(knownBytes, this.#session.documentId);
  }

  #rememberBytes(bytes: ArrayBuffer, diagramId: string | null): void {
    this.#lastKnownBytes = bytes;
    this.#lastKnownAt = this.#now();
    this.#lastKnownDiagramId = diagramId;
  }

  /** The list summary of the open diagram, from the core (`diagram.summary`). */
  async #summary(savedAt: string): Promise<DiagramSummary> {
    const summary = await this.#session.summary();
    return {
      id: summary.document_id,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt,
      // Only while Download is the save place, so other summaries keep their shape.
      ...(this.downloadFileName !== null ? { downloadFileName: this.downloadFileName } : {}),
      ...(summary.locked ? { isLocked: true as const } : {}),
    };
  }

  /** A draft newer than the saved diagram (or of a diagram never saved here) is offered. */
  async #findRecoveryDraft(diagramId: string): Promise<void> {
    if (this.status !== "ready" && this.status !== "not_found") {
      return;
    }
    let draft: RecoveryDraft | null;
    try {
      draft = await this.#recoveryDrafts.read(diagramId);
    } catch {
      return;
    }
    // What a live diagram kept was not on the server, whatever others stored since.
    if (draft && (draft.kept || this.savedAt === null || draft.writtenAt > this.savedAt)) {
      this.recoveryDraft = draft;
    }
  }

  /** The diagram's summary in this browser; null when it was never saved here. */
  async #savedSummaryOf(diagramId: string): Promise<DiagramSummary | null> {
    try {
      const summaries = await this.#storage.list();
      return summaries.find((summary) => summary.id === diagramId) ?? null;
    } catch {
      // Blocked storage: the diagram still opens; Save says what is wrong.
      return null;
    }
  }
}

const contextKey = Symbol("diagram-storage-controller");

export function provideDiagramStorageController(
  controller: DiagramStorageController,
): DiagramStorageController {
  return setContext(contextKey, controller);
}

/** The controller of the open diagram; undefined in the sample diagram's design preview. */
export function useDiagramStorageController(): DiagramStorageController | undefined {
  return getContext<DiagramStorageController | undefined>(contextKey);
}
