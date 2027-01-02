// Open, Save, Save as, Make a copy, Diagram settings, and undo and redo of the real document for
// the editor, with the toasts that report how each went (PG-08.1, PG-08.5, PG-09.1, PG-11.1 to
// PG-11.3, DM-04.1, DM-04.2, PG-09.6, PG-09.7, PG-09.8). When browser storage is full or blocked, or a
// linked file was not written, the message offers Save as instead (PG-08.5).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { showRefusedStepMessage, showUndoMessage } from "#lib/features/canvas-ui/undo-message.ts";
import { CoreRequestError } from "#lib/core";
import { countAction } from "#lib/features/usage-analytics/count-action.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import type { FileStorage } from "#lib/storage/file-storage.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

import type { DiagramCommands, DocumentHistory } from "./diagram-commands.ts";
import type {
  DiagramStorageController,
  SaveAsChoice,
  SaveAsOutcome,
  SaveResult,
} from "./diagram-storage-controller.svelte.ts";
import {
  dismissFileChangedNotice,
  dismissMergedNotice,
  showFileChangedNotice,
  showMergedNotice,
  type FileChangedNotice,
} from "./file-changed-notice.ts";
import type { MergeAnswer, MergedChanges } from "./merge-view.ts";
import type { MakeCopyChoice } from "./make-copy-dialog.svelte";
import { copyIntoDiagram, makeDiagramCopy } from "./make-diagram-copy.ts";
import { openFileInEditor, type OpenFilePlace } from "./open-file-command.ts";
import type { OpenedFileHandOff } from "./opened-files.ts";
import type { RestoreSteps } from "./restore-steps.ts";
import { describeNotRestored, describeRefusedStep } from "./refused-step.ts";
import type { StepNotes } from "./step-notes.ts";
import { describeStorageProblem, linkedFilePath } from "./save-places.ts";

type CommandOptions = {
  /** Null for the sample diagram, which is never saved. */
  controller: DiagramStorageController | null;
  /** The open document's core session; null for the sample diagram. */
  session: CoreSession | null;
  /** Starts a second core session, for Make a copy and for reading an SQL file. */
  startSession: () => Promise<CoreSession>;
  /** The snap grid's step; null when snapping is off. */
  gridStep: () => number | null;
  diagrams: StorageAdapter;
  /** On a server, the storage that puts a new diagram into the team or, for null, Personal. */
  diagramsCreatedIn?: (teamId: string | null) => StorageAdapter;
  files: FileStorage;
  handOff: OpenedFileHandOff;
  diagramId: string;
  /** True for a file from a newer format version, a locked diagram, or while another tab edits it. */
  isReadOnly: () => boolean;
  /**
   * Whether the diagram can still be saved although it is read-only, as on a locked one (DM-12.3).
   * When not given, only where it can be changed.
   */
  isSavingKept?: () => boolean;
  /**
   * Whether Make a copy works now, also where the diagram cannot be changed (TM-03.4). When not
   * given, only where it can be changed.
   */
  isCopyAllowed?: () => boolean;
  /** Why the person's level keeps them from saving, in words, or null when it does not. */
  levelReason?: () => string | null;
  /** Opens the Diagram settings dialog. */
  openSettings: () => void;
  /**
   * Opens the Save as dialog (PG-11.1). The three Save as options are left out only for the
   * sample diagram (no controller), whose design preview has its own Save as.
   */
  openSaveAs?: () => void;
  /** Closes the Save as dialog once Save as saved. */
  closeSaveAs?: () => void;
  /**
   * Opens the Make a copy dialog (DM-04.1, DM-04.2); left out only for the sample diagram (no
   * controller), whose design preview has its own.
   */
  openMakeCopy?: () => void;
  /** Where an opened file's diagram opens (diagram-place.ts). */
  place: DiagramPlace;
  /** Called with the place once Save as saved, so the dialog selects it next time (PG-11.2). */
  rememberSavePlace?: (choice: SaveAsChoice) => void;
  /**
   * Opens another saved diagram's editor page. `isLeavingChanges` opens it without asking about
   * this diagram's unsaved changes, which the other diagram already holds (SV-06.10).
   */
  openDiagram: (diagramId: string, openOptions?: { isLeavingChanges?: boolean }) => Promise<void>;
  /** The name of a person who edits the diagram too, for the notice of a refused undo (RT-05.2). */
  nameOfUser?: (userId: string) => string | null;
  /** The restores among the steps, for the notice of one that stays (RT-05.5). */
  restoreSteps?: RestoreSteps;
  /** What is known of single steps, such as applied proposals (PR-04.4). */
  stepNotes?: StepNotes;
  /** View after a merge (PG-19.2): compares the diagram from before with the open one. */
  viewMergedChanges?: (before: ArrayBuffer) => void;
  /** The current time as ISO 8601. */
  now: () => string;
  /**
   * The diagrams are kept on the server (DM-03.1, D2 of the server-saving plan): it is the only save place, so the
   * toasts name no place and offer no Save as. False when not given.
   */
  isOnServer?: boolean;
};

/** How long a storage problem stays on screen, so there is time to choose Save as. */
const storageProblemToastMilliseconds = 20_000;

export function createDiagramCommands(options: CommandOptions): DiagramCommands {
  const { controller, session, files, handOff, diagramId, isReadOnly, openSettings } = options;
  const isOnServer = options.isOnServer ?? false;

  const openSaveAsDialog = options.openSaveAs ?? (() => undefined);
  /**
   * Save as on the problem toasts (PG-08.5, PG-09.6), in place of the save that failed; none in
   * server mode, which has no Save as (D2 of the server-saving plan).
   */
  const saveAsInstead = isOnServer
    ? {}
    : { action: { label: messages.saving.saveAsInstead, onClick: openSaveAsDialog } };

  function openSaveAs(): void {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    openSaveAsDialog();
  }

  async function save(): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    reportSaveResult(controller, await controller.save());
  }

  const canKeep = (): boolean =>
    controller === null ||
    (controller.status === "ready" && (options.isSavingKept?.() ?? !isReadOnly()));

  async function setDiagramLocked(isDiagramLocked: boolean): Promise<void> {
    if (!controller || !session || !canKeep()) {
      return;
    }
    const { announced, notLocked, notUnlocked } = editorMessages.diagramLock;
    let merged: MergedChanges | null = null;
    if (isDiagramLocked) {
      // A locked diagram takes no changes, so those made elsewhere go in first (PG-19.8).
      const before = await controller.mergeBeforeLock();
      merged = before.merged;
      if (before.refused !== null) {
        reportSaveResult(controller, before.refused);
        tellMerged(merged);
        return;
      }
    }
    try {
      await session.apply(isDiagramLocked ? announced.locked : announced.unlocked, [
        { op: "diagram.lock", locked: isDiagramLocked },
      ]);
    } catch (error) {
      toast.error(isDiagramLocked ? notLocked : notUnlocked, {
        description: (error as Error).message,
      });
      tellMerged(merged);
      return;
    }
    await saveLock(controller);
    tellMerged(merged);
  }

  /**
   * Saves the lock with every change that was not saved yet (DM-12.1), on the click, so a linked file
   * can ask for permission. The mark in the top bar shows that it worked, so only a problem and a file
   * that was downloaded are told. A save that failed leaves the lock on screen, not saved.
   */
  async function saveLock(controller: DiagramStorageController): Promise<void> {
    const result = await controller.save();
    const isPlainSuccess = result.ok && result.fileProblem === null;
    if (!isPlainSuccess || controller.downloadFileName !== null) {
      reportSaveResult(controller, result);
    }
  }

  async function saveAs(choice: SaveAsChoice): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    try {
      reportSaveAsOutcome(controller, choice, await controller.saveAs(choice));
    } catch (error) {
      toast.error(messages.saving.notSaved, { description: (error as Error).message });
    }
  }

  async function replaceFile(): Promise<void> {
    if (!controller) {
      return;
    }
    try {
      reportSaveAsOutcome(
        controller,
        { place: "device", fileName: "" },
        await controller.replaceFile(),
      );
    } catch (error) {
      toast.error(messages.saving.notSaved, { description: (error as Error).message });
    }
  }

  /**
   * A cancelled folder window or the Replace question leaves Save as open with nothing reported;
   * once saved the dialog closes, the place is remembered and the save is reported.
   */
  function reportSaveAsOutcome(
    controller: DiagramStorageController,
    choice: SaveAsChoice,
    outcome: SaveAsOutcome,
  ): void {
    if (outcome.outcome !== "saved") {
      return;
    }
    options.closeSaveAs?.();
    if (outcome.result.ok) {
      options.rememberSavePlace?.(choice);
    }
    reportSaveResult(controller, outcome.result);
  }

  /**
   * The toast for a Save, by the place it wrote (as the design preview's), and none for a changed
   * file, whose question the editor shows (PG-09.7), a revision conflict, whose question the editor
   * shows too (SV-06.10), or a diagram never saved, which opens Save as. A failed server save says
   * the server's reason (SV-06.11).
   */
  function reportSaveResult(controller: DiagramStorageController, result: SaveResult): void {
    const savePlace = controller.savePlace;
    if (result.ok && result.fileProblem === null && savePlace !== null && savePlace !== "server") {
      countAction?.("diagram saved", savePlace);
    }
    const linkedFile = controller.linkedFile;
    if (!result.ok && result.reason === "file_changed") {
      return;
    }
    if (!result.ok && result.reason === "storage" && result.problem === "conflict") {
      return;
    }
    if (!result.ok && result.reason === "storage" && controller.endedAccess !== null) {
      // The editor's banner says it, with the ways to keep the changes (TM-03.5).
      return;
    }
    if (!result.ok && (result.reason === "signed_out" || result.reason === "app_updated")) {
      // So do those of a session that ended (RT-04.4) and of an update (RT-04.8).
      return;
    }
    if (!result.ok && result.reason === "not_merged") {
      toast.error(messages.fileChanged.notMerged, {
        description: result.message,
        duration: storageProblemToastMilliseconds,
        ...saveAsInstead,
      });
      return;
    }
    if (!result.ok && result.reason === "code_waits") {
      toast.error(messages.saveStatus.codeWaits(result.hasErrors));
      return;
    }
    if (!result.ok && result.reason === "never_saved") {
      openSaveAsDialog();
      return;
    }
    if (result.ok && result.fileProblem !== null) {
      // PG-09.6: browser storage is saved, the linked file is not.
      toast.error(messages.saving.fileNotWritten(linkedFile?.fileName ?? ""), {
        description: messages.linkedFileProblems[result.fileProblem],
        duration: storageProblemToastMilliseconds,
        ...saveAsInstead,
      });
    } else if (result.ok && linkedFile) {
      if (!result.isMerged) {
        // After a merge its own message says it, with Undo (PG-19.2).
        toast.success(messages.saving.savedToFile(linkedFilePath(linkedFile)));
      }
    } else if (result.ok && controller.downloadFileName !== null) {
      toast.success(messages.saving.downloaded(controller.downloadFileName));
    } else if (result.ok) {
      toast.success(isOnServer ? messages.saving.saved : messages.saving.savedInBrowser);
    } else if (result.reason === "read_only") {
      toast.error(messages.saving.notSaved, {
        description: options.levelReason?.() ?? messages.saving.readOnly,
      });
    } else if (result.downloadedAs !== undefined) {
      // Download still gave the user the file; only the browser's copy is missing.
      toast.warning(messages.saving.downloadedWithoutBrowserCopy(result.downloadedAs), {
        description: messages.storageProblems[result.problem],
        duration: storageProblemToastMilliseconds,
      });
    } else {
      toast.error(messages.saving.notSaved, {
        description:
          controller.storageProblemReason ?? describeStorageProblem(result.problem, isOnServer),
        duration: storageProblemToastMilliseconds,
        ...saveAsInstead,
      });
    }
  }

  /** Reload in the revision conflict question (SV-06.10): the saved version replaces this tab's. */
  async function reloadStoredVersion(): Promise<void> {
    if (!controller) {
      return;
    }
    await controller.reloadStoredVersion();
    if (controller.status === "ready") {
      toast(messages.revisionConflict.reloaded);
    }
  }

  /**
   * Save as a copy in the revision conflict question (SV-06.10), and where the person's access ended
   * (TM-03.5): this tab's version becomes a new diagram with new ids, saved in Personal and opened;
   * the diagram on the server is not written. A copy that could not be saved leaves all as it was.
   */
  async function saveChangesAsCopy(
    openSources?: readonly (() => Promise<CoreSession>)[],
  ): Promise<void> {
    if (!controller || !session) {
      return;
    }
    const copyOf = (source: CoreSession): Promise<string> =>
      makeDiagramCopy({
        source,
        startSession: options.startSession,
        storage: options.diagrams,
        copyName: messages.makeCopy.copyName,
        now: options.now,
      });
    let copyId = "";
    try {
      if (openSources === undefined) {
        copyId = await copyOf(session);
      }
      for (const openSource of openSources ?? []) {
        const source = await openSource();
        try {
          copyId = await copyOf(source);
        } finally {
          source.close();
        }
      }
    } catch (error) {
      toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
      return;
    }
    await controller.dropChangesKeptInCopy();
    await options.openDiagram(copyId, { isLeavingChanges: true });
    toast.success(messages.revisionConflict.copySaved);
  }

  async function overwriteChangedFile(): Promise<void> {
    if (!controller) {
      return;
    }
    dismissFileChangedNotice();
    reportSaveResult(controller, await controller.overwriteChangedFile());
  }

  async function openFileVersion(): Promise<void> {
    const linkedFile = controller?.linkedFile;
    if (!controller || !linkedFile) {
      return;
    }
    dismissFileChangedNotice();
    await controller.openFileVersion();
    if (controller.status === "ready") {
      toast.success(messages.fileChanged.opened(linkedFilePath(linkedFile)));
    }
  }

  /** Open the version in the question about a changed file, or about what another tab saved (PG-19.6). */
  async function openAskedVersion(): Promise<void> {
    if (controller?.fileChangedQuestion?.place !== "other_tab") {
      await openFileVersion();
      return;
    }
    await controller.openOtherTabsVersion();
    if (controller.status === "ready") {
      toast.success(messages.changedInOtherTab.opened);
    }
  }

  /** The merge dialog's answer (PG-19.3, PG-19.8), which the save waits for. */
  async function answerMerge(answer: MergeAnswer): Promise<void> {
    const source = controller?.mergeQuestion?.source;
    if (!controller || !source) {
      return;
    }
    if (answer !== "cancel") {
      dismissFileChangedNotice();
    }
    controller.answerMerge(answer);
    if (answer === "open_file_version") {
      await controller.whenMerged();
      if (controller.status === "ready") {
        toast.success(
          source.place === "file"
            ? messages.fileChanged.opened(source.name)
            : messages.changedInOtherTab.opened,
        );
      }
    }
  }

  /** The message after a merge, until another step follows, which Undo would take back instead. */
  function tellMerged(merged: MergedChanges | null): void {
    if (merged === null) {
      return;
    }
    dismissFileChangedNotice();
    const stopFollowing = session?.onHistory(() => {
      stopFollowing?.();
      dismissMergedNotice();
    });
    const fileName = merged.sourceNames.join(" and ");
    showMergedNotice(
      { count: merged.count, fileName, isOtherTextLeftOut: merged.isOtherTextLeftOut },
      {
        onView: () => options.viewMergedChanges?.(merged.before),
        onUndo: () => void undoMerge(merged),
      },
    );
  }

  async function undoMerge({ sourceNames, stepCount }: MergedChanges): Promise<void> {
    const mergeSteps: (string | null)[] = sourceNames.map(messages.fileChanged.mergeStep);
    await session?.whenEditsSettle();
    for (let undone = 0; undone < stepCount; undone += 1) {
      // What was typed in the code is a later step.
      if (!session || !mergeSteps.includes(session.history.undoLabel)) {
        return;
      }
      await undo();
    }
  }

  /**
   * The notice about a linked file changed on disk. Where the file can be merged, the save status alone
   * says what autosave found, as on the design preview (PG-19.7), and after opening from the list the
   * button merges. Otherwise it asks which version to keep. A diagram opened from the list without
   * anything that the file lacks opens the file's version at once.
   */
  function tellFileChanged(notice: FileChangedNotice): void {
    const canMerge = notice.canMerge === true;
    if (notice.foundBy === "autosave" && canMerge) {
      return;
    }
    const offersMerge = canMerge && controller?.hasChangesMissingFromFile === true;
    const decide = () => {
      if (!controller || !canKeep()) {
        return;
      }
      if (notice.foundBy === "opening" && !controller.hasChangesMissingFromFile) {
        void openFileVersion();
      } else if (canMerge) {
        void save();
      } else {
        void controller.askAboutChangedFile();
      }
    };
    showFileChangedNotice(notice, decide, { offersMerge });
  }

  async function unlinkFile(): Promise<void> {
    dismissFileChangedNotice();
    const path = await controller?.unlinkFile();
    if (path) {
      toast(messages.saving.unlinked(path));
    }
  }

  async function open(openOptions: { where?: OpenFilePlace } = {}): Promise<void> {
    try {
      const file = await files.chooseFile();
      await openFileInEditor(file, {
        where: openOptions.where,
        handOff,
        currentDiagramId: diagramId,
        openHere: controller ? (chosen) => controller.openFile(chosen) : undefined,
        startSession: options.startSession,
        place: options.place,
      });
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  function makeCopy(): void {
    if (!controller || !session) {
      toast(messages.makeCopy.sampleNotCopied);
      return;
    }
    options.openMakeCopy?.();
  }

  /**
   * Make a copy in the dialog: a new diagram, opened (DM-04.1), or added into a saved diagram
   * while this one stays open (DM-04.2).
   */
  async function makeCopyAs(choice: MakeCopyChoice): Promise<void> {
    if (!controller || !session) {
      toast(messages.makeCopy.sampleNotCopied);
      return;
    }
    if (choice.target === "existing") {
      try {
        const target = await copyIntoDiagram({
          source: session,
          startSession: options.startSession,
          storage: options.diagrams,
          targetDiagramId: choice.diagramId,
          onConflict: choice.onConflict,
          gridStep: options.gridStep(),
          now: options.now,
        });
        toast.success(messages.makeCopyDialog.addedTo(target.name));
      } catch (error) {
        toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
      }
      return;
    }
    try {
      const copyId = await makeDiagramCopy({
        source: session,
        startSession: options.startSession,
        storage: options.diagramsCreatedIn?.(choice.teamId ?? null) ?? options.diagrams,
        copyName: messages.makeCopy.copyName,
        now: options.now,
      });
      await options.openDiagram(copyId);
      toast.success(isOnServer ? messages.makeCopy.madeOnServer : messages.makeCopy.made);
    } catch (error) {
      toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
    }
  }

  // Undo and redo go to the core for a real document; edits are refused while another tab edits.
  // Each says what it changed with the opposite action as its button (SE-04.4).
  // A step that somebody else's change keeps in place says so, and the next request takes the one
  // behind it (RT-05.2).
  const turnStep = async (kind: "undo" | "redo", runOpposite: () => Promise<void>) => {
    if (!session) {
      return;
    }
    await session.whenEditsSettle();
    const { history: steps } = session;
    const label = kind === "undo" ? steps.undoLabel : steps.redoLabel;
    const note = options.stepNotes?.of(kind === "undo" ? steps.undoStep : steps.redoStep);
    try {
      const notRestored = await (kind === "undo" ? session.undo() : session.redo());
      options.restoreSteps?.turned(kind, label);
      if (label) {
        showUndoMessage(kind, label, () => void runOpposite(), {
          description: describeNotRestored(notRestored),
          offer: kind === "undo" ? note?.offerAfterUndo : undefined,
        });
      }
    } catch (error) {
      if (error instanceof CoreRequestError && error.code === "locked") {
        // Asked for while the lock was on its way.
        showRefusedStepMessage(error.message);
        return;
      }
      const { nameOfUser, restoreSteps } = options;
      const versionBefore = note?.versionBefore ?? restoreSteps?.versionBefore(kind, label);
      const refusal = describeRefusedStep(kind, error, { nameOfUser, versionBefore });
      if (refusal === null) {
        throw error;
      }
      restoreSteps?.refused(kind, label);
      showRefusedStepMessage(refusal);
    }
  };
  const undo = (): Promise<void> => turnStep("undo", redo);
  const redo = (): Promise<void> => turnStep("redo", undo);
  const history: DocumentHistory | null = session
    ? {
        undo,
        redo,
        hasPendingEdits: () => session.hasPendingEdits(),
        isTurnPending: () => session.isTurnPending,
        undoLabel: () => session.history.undoLabel,
        redoLabel: () => session.history.redoLabel,
        canUndo: () => session.history.canUndo && !isReadOnly(),
        canRedo: () => session.history.canRedo && !isReadOnly(),
      }
    : null;

  return {
    open,
    save,
    reportSaveResult: (result) => {
      if (controller) {
        reportSaveResult(controller, result);
      }
    },
    openSaveAs,
    saveAs,
    replaceFile,
    cancelReplace: () => controller?.cancelReplace(),
    makeCopy,
    makeCopyAs,
    canMakeCopy: () =>
      controller?.status === "ready" && (options.isCopyAllowed?.() ?? !isReadOnly()),
    history,
    openSettings: () => {
      if (!controller) {
        toast(messages.diagramSettings.sampleNotEditable);
        return;
      }
      openSettings();
    },
    // The sample's Save explains that it is not saved, so it stays available there.
    canSave: () =>
      controller === null ||
      (canKeep() &&
        (!isReadOnly() || controller.hasUnsavedChanges || controller.savePlace === null)),
    canKeep,
    setDiagramLocked,
    overwriteChangedFile,
    openFileVersion: openAskedVersion,
    tellFileChanged,
    cancelFileChanged: () => controller?.cancelFileChanged(),
    answerMerge,
    tellMerged,
    reloadStoredVersion,
    saveChangesAsCopy,
    closeConflictQuestion: () => controller?.closeConflictDialog(),
    unlinkFile,
    isLinked: () => (controller?.link ?? null) !== null,
    linkedFilePath: () => (controller?.linkedFile ? linkedFilePath(controller.linkedFile) : null),
  };
}
