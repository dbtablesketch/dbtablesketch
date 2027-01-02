<script lang="ts">
  // The editor for a real diagram (11-ui-architecture.md, Editor layout): top bar with the menus,
  // the left panel (Tables and Inspector), the canvas, the right panel (Issues and History) and
  // the status bar. The diagram lives in the core (CoreSession); the light index, the render cache, table details
  // and the selection follow its events, and every edit is a `session.apply` (D14). Its storage
  // controller opens and saves it (PG-08, PG-09); one tab edits a diagram at a time (PG-08.6),
  // and leaving with unsaved changes asks first (PG-08.4, PG-08.7).
  import type { Diagram, Dialect, IndexEntry } from "@dbtablesketch/core-protocol";
  import PresentationIcon from "@lucide/svelte/icons/presentation";
  import { onDestroy, onMount, tick, untrack, type Snippet } from "svelte";

  import { beforeNavigate, goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion, isServerMode, staticAppAddress } from "#lib/app-info.ts";
  import { applyEdit } from "#lib/commands/apply-edit.ts";
  import {
    ClipboardActions,
    provideClipboardActions,
  } from "#lib/commands/clipboard-actions.svelte.ts";
  import { ColumnActions, provideColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import {
    NoteAndGroupActions,
    provideNoteAndGroupActions,
  } from "#lib/commands/note-and-group-actions.ts";
  import {
    CommandRegistry,
    provideCommandRegistry,
    type CommandId,
    type EditorCommand,
  } from "#lib/commands/command-registry.ts";
  import { DialectActions } from "#lib/commands/dialect-actions.svelte.ts";
  import { createEditorCommands } from "#lib/commands/editor-commands.ts";
  import {
    isInMenuOrDialog,
    isKeyOfMenuOrDialog,
    isTyping,
    isUsedByCodeEditor,
    matchesShortcut,
  } from "#lib/commands/shortcuts.ts";
  import { IndexActions, provideIndexActions } from "#lib/commands/index-actions.svelte.ts";
  import {
    RelationshipActions,
    provideRelationshipActions,
  } from "#lib/commands/relationship-actions.svelte.ts";
  import { TableActions, provideTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { newObjectId, startCoreWorker } from "#lib/core";
  import { CanvasState, provideCanvasState } from "#lib/features/canvas/canvas-state.svelte.ts";
  import type { CanvasLayerView } from "#lib/features/canvas/canvas-layer-view.ts";
  import DiagramCanvas from "#lib/features/canvas/diagram-canvas.svelte";
  import CodePane from "#lib/features/code-mode/code-pane.svelte";
  import { CodePaneState } from "#lib/features/code-mode/code-pane-state.svelte.ts";
  import { CodeActions, createCodeCommands } from "#lib/features/code-mode/code-actions.ts";
  import { CodeJump, showCodeBesideCanvas } from "#lib/features/code-mode/code-jump.svelte.ts";
  import { sessionJumpCanvas } from "#lib/features/code-mode/session-jump-canvas.ts";
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import { sessionCodeSource } from "#lib/features/code-mode/session-code-source.ts";
  import CodeSplit from "#lib/features/code-mode/code-split.svelte";
  import {
    commandActions,
    type PaletteAction,
    type PaletteColumnFinder,
    type PaletteTable,
  } from "#lib/features/canvas-ui/command-palette-entries.ts";
  import CommandPalette from "#lib/features/canvas-ui/command-palette.svelte";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import ExportDialog from "#lib/features/canvas-ui/export-dialog/export-dialog.svelte";
  import ImportDialog from "#lib/features/canvas-ui/import-dialog/import-dialog.svelte";
  import { ImportFlow } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
  import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
  import AboutDialog from "#lib/features/canvas-ui/about-dialog.svelte";
  import DocsLinkButton from "#lib/features/canvas-ui/docs-link-button.svelte";
  import SaveToAccountButton from "#lib/features/canvas-ui/save-to-account-button.svelte";
  import ShortcutsSheet from "#lib/features/canvas-ui/shortcuts-sheet.svelte";
  import { assistantInEditor } from "#lib/features/assistant/load-assistant-panel.ts";
  import { discussionsInEditor } from "#lib/features/discussions/load-discussions-panel.ts";
  import { proposalsInEditor } from "#lib/features/proposals/load-proposals-panel.ts";
  import { loadOpenedLinkLog } from "#lib/features/diagram-links/load-diagram-links.ts";
  import { RestoreSteps } from "#lib/features/diagrams/restore-steps.ts";
  import { StepNotes } from "#lib/features/diagrams/step-notes.ts";
  import { createDiagramCommands } from "#lib/features/diagrams/create-diagram-commands.ts";
  import { otherDiagrams, type DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import DiagramSettingsDialog from "#lib/features/diagrams/diagram-settings-dialog.svelte";
  import {
    DiagramStorageController,
    provideDiagramStorageController,
    type EndedAccess,
  } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
  import { DiagramTabLock } from "#lib/features/diagrams/diagram-tab-lock.svelte.ts";
  import {
    dismissFileChangedNotice,
    dismissMergedNotice,
  } from "#lib/features/diagrams/file-changed-notice.ts";
  import FileChangedDialog from "#lib/features/diagrams/file-changed-dialog.svelte";
  import RevisionConflictDialog from "#lib/features/diagrams/revision-conflict-dialog.svelte";
  import {
    receiveTransferredFile,
    transferSearchParameter,
  } from "#lib/features/diagrams/file-transfer.ts";
  import { loadAccountPlaces } from "#lib/features/diagrams/load-account-places.ts";
  import { loadFileMerge, loadMergeDialog } from "#lib/features/diagrams/load-file-merge.ts";
  import { loadSaveToAccount } from "#lib/features/diagrams/load-save-to-account.ts";
  import { newDiagramAddress } from "#lib/features/diagrams/new-diagram-link.ts";
  import PreferencesDialog from "#lib/features/diagrams/preferences-dialog.svelte";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import SaveAsDialog from "#lib/features/diagrams/save-as-dialog.svelte";
  import {
    moveSearchParameter,
    takeMoveRequest,
  } from "#lib/features/diagrams/save-to-account-request.ts";
  import SavedDiagramsDialog, {
    type SavedDiagramChoice,
  } from "#lib/features/diagrams/saved-diagrams-dialog.svelte";
  import {
    describeSaveStatus,
    linkedFilePath,
    savePlacesFor,
  } from "#lib/features/diagrams/save-places.ts";
  import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { ViewPreferences } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import { recoverSearchParameter } from "#lib/features/diagrams/recover-address.ts";
  import {
    forgetUntouchedDiagram,
    keepUntouchedDiagram,
    readUntouchedDiagram,
  } from "#lib/features/diagrams/untouched-diagrams.ts";
  import LeaveWithoutSavingDialog from "#lib/features/diagrams/leave-without-saving-dialog.svelte";
  import MakeCopyDialog from "#lib/features/diagrams/make-copy-dialog.svelte";
  import { newerFileWarning } from "#lib/features/diagrams/newer-file-warning.ts";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import OpenWithUnsavedChangesDialog from "#lib/features/diagrams/open-with-unsaved-changes-dialog.svelte";
  import {
    useOpenedFileHandOff,
    type LinkedDiagramFile,
  } from "#lib/features/diagrams/opened-files.ts";
  import {
    usePendingImportHandOff,
    type PendingImport,
  } from "#lib/features/diagrams/pending-imports.ts";
  import { currentTimeIso, describeSavedTime } from "#lib/features/diagrams/saved-time.ts";
  import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
  import { docsTableAddress } from "#lib/features/docs/docs-addresses.ts";
  import { InstallApp, installAppCommand } from "#lib/features/offline-app/install-app.svelte.ts";
  import { openPage } from "#lib/features/offline-app/open-page.svelte.ts";
  import { createEditorExportSource } from "#lib/features/import-export/editor-export-source.ts";
  import { createEditorImportSource } from "#lib/features/import-export/editor-import-source.ts";
  import InspectorPanel from "#lib/features/inspector/inspector-panel.svelte";
  import { leaveTypedField } from "#lib/features/canvas-ui/shown-text.svelte.ts";
  import { dialectChangeIssues } from "#lib/features/issues/dialect-change-issues.ts";
  import { issueFix, type IssueFixContext } from "#lib/features/issues/issue-fixes.ts";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import { orderPanelIssues } from "#lib/features/issues/order-panel-issues.ts";
  import type { LiveSaving } from "#lib/features/live/live-saving.svelte.ts";
  import {
    loadAppUpdatedBanner,
    loadKeptCodeRestorer,
    loadLiveSaving,
    loadLockedOutChanges,
    loadRefusedChangesDialog,
    loadSignedOutBanner,
  } from "#lib/features/live/load-live-saving.ts";
  import type { DiagramPresence } from "#lib/features/presence/diagram-presence.svelte.ts";
  import { otherCursorsCommand } from "#lib/features/presence/other-cursors-command.ts";
  import { namesOfEditors } from "#lib/features/presence/present-people-list.ts";
  import { loadDiagramPresence, loadPresenceViews } from "#lib/features/presence/load-presence.ts";
  import type { PanelIssue } from "#lib/features/issues/panel-issue.ts";
  import { allowedActionsOf } from "#lib/features/diagrams/access-level-rules.ts";
  import {
    forgetUnchangedTemplateDiagram,
    isUnchangedTemplateDiagram,
  } from "#lib/features/diagrams/unchanged-templates.ts";
  import { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";
  import {
    loadManageAccessDialog,
    loadServerPeopleAccess,
    loadDiagramLinkMaker,
    loadShareImage,
    loadShareControls,
    loadSnapshotShare,
  } from "#lib/features/sharing/load-share-controls.ts";
  import {
    ExpandedTables,
    provideExpandedTables,
  } from "#lib/features/tables-panel/expanded-tables.svelte.ts";
  import TablesPanel from "#lib/features/tables-panel/tables-panel.svelte";
  import { TakeToAiOpening } from "#lib/features/take-to-ai/take-to-ai-opening.svelte.ts";
  import {
    schemaWithIds,
    selectionToTakeOf,
    type AnswerPorts,
    type TakeToAiSource,
  } from "#lib/features/take-to-ai/take-to-ai-source.ts";
  import { agentToolsPreference } from "#lib/features/agent-tools/agent-tools-preference.svelte.ts";
  import { offerAgentTools } from "#lib/features/agent-tools/load-agent-tools.ts";
  import {
    ChangeReviewState,
    showWhatIsNew,
  } from "#lib/features/change-review/change-review-state.svelte.ts";
  import { offerReviewHook } from "#lib/features/change-review/review-hook.ts";
  import type { CompareSide } from "#lib/features/version-history/compare/compare-side.ts";
  import { loadCompareMode } from "#lib/features/version-history/compare/load-compare-mode.ts";
  import {
    loadHistoryPanel,
    loadVersionDialogs,
    loadVersionHistoryState,
  } from "#lib/features/version-history/load-history-panel.ts";
  import {
    compareSearchParameter,
    openVersionPage,
    restoreSearchParameter,
  } from "#lib/features/version-history/version-addresses.ts";
  import type { VersionDialog } from "#lib/features/version-history/version-dialog.ts";
  import type { VersionHistoryState } from "#lib/features/version-history/version-history-state.svelte.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { liveMessages } from "#lib/i18n/live-messages.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { Announcer, setAnnouncerContext } from "#lib/state/announcer.svelte.ts";
  import { CoreSession, provideCoreSession } from "#lib/state/core-session.svelte.ts";
  import { DiagramEnums, provideDiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
  import { DiagramIndex, provideDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { heldWhile } from "#lib/state/held-while.svelte.ts";
  import { LayoutState, provideLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { MemoryMonitor, provideMemoryMonitor } from "#lib/state/memory-monitor.svelte.ts";
  import { passedMemoryLimits, takeSessionWarning } from "#lib/state/memory-warning.ts";
  import { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { SelectionState, provideSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { TableCap } from "#lib/state/table-cap.ts";
  import { TableDetails, provideTableDetails } from "#lib/state/table-details.svelte.ts";
  import { TableSearch, provideTableSearch } from "#lib/state/table-search.svelte.ts";
  import { TypeCatalogState, provideTypeCatalog } from "#lib/state/type-catalog.svelte.ts";
  import { ViewportState, provideViewportState } from "#lib/state/viewport-state.svelte.ts";
  import type { ShareImageSender } from "#lib/features/sharing/share-image-sender.ts";
  import type { ThumbnailUploader } from "#lib/features/thumbnails/thumbnail-uploader.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import type { AccountPlaceChoices } from "#lib/storage/account-place.ts";
  import { ServerStorage } from "#lib/storage/server-storage.ts";
  import { storageProblemOf, type DiagramSummary } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";
  import type {
    LoadedVersion,
    VersionInput,
    VersionSummary,
  } from "#lib/storage/version-storage.ts";

  import { followAskedAddress } from "./asked-address.svelte.ts";
  import { CoreCrashRecovery } from "./core-crash-recovery.ts";
  import DialectMenu from "./dialect-menu.svelte";
  import { useEditorHost } from "./editor-host.svelte.ts";
  import EditorStatePage from "./editor-state-page.svelte";
  import EditorStatusBar from "./editor-status-bar.svelte";
  import EditorTopBar from "./editor-top-bar.svelte";
  import LeftPanel from "./left-panel.svelte";
  import MemorySummary from "./memory-summary.svelte";
  import { showMemoryWarning } from "./memory-warning-toast.ts";
  import RightPanel from "./right-panel.svelte";
  import { focusRegion } from "./region-cycle.ts";
  import { followShowOnCanvas } from "./show-on-canvas.svelte.ts";
  import { switchableDialects } from "./switchable-dialects.ts";

  // The route re-creates this component for every diagram id ({#key}), so the id is fixed here.
  // `overEditor` is drawn over the open editor and finds the editor's state in its context.
  let { diagramId, overEditor }: { diagramId: string; overEditor?: Snippet } = $props();

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const isOnServer = place.kind === "server";
  const { rememberedValues } = storage;
  const { isKeptNowhere = false } = place;
  /** Keeps this editor open behind the diagram's docs (DC-01.3). */
  const host = useEditorHost();
  // svelte-ignore state_referenced_locally
  const docsAddress = place.docsPath(diagramId);
  const handOff = useOpenedFileHandOff();
  const pendingImports = usePendingImportHandOff();
  // A crashed core worker restarts with the diagram reopened (CR-02.4).
  const crashRecovery = new CoreCrashRecovery(startCoreWorker);
  // One live region says every change, undo and redo (TH-04.3).
  const announcer = setAnnouncerContext(new Announcer());
  const session = provideCoreSession(new CoreSession(crashRecovery.client(), announcer));
  if (place.readTableCap !== undefined) {
    session.tableCap = new TableCap(place.readTableCap(), () => void saveToAccount());
  }
  const startShortSession = shortSessionStarter(place);
  // The server's own calls (thumbnails), null for diagrams kept in this browser. The build's constant
  // comes first, so the static build has none of ServerStorage.
  const serverStorage =
    isServerMode && storage.diagrams instanceof ServerStorage ? storage.diagrams : null;
  /** Live editing (RT-07.1); a constant here for the same reason as the next one. */
  const loadLive = loadLiveSaving;
  const loadPresence = loadDiagramPresence;
  /** Manage access's people and groups (TM-04); a constant here, so its check holds in a function. */
  const loadPeopleRequests = loadServerPeopleAccess;
  /**
   * Who can look at the diagram (SH-02) and what this person may do with it (TM-03.4), null for
   * diagrams kept in this browser.
   */
  const access =
    serverStorage === null
      ? null
      : new DiagramAccess({
          // Going private and New link delete the image on the server (SH-04.3).
          setVisibility: async (visibility) => {
            const stored = await serverStorage.setVisibility(diagramId, visibility);
            sendShareImage();
            return stored;
          },
          makeNewLink: async () => {
            const stored = await serverStorage.makeNewLink(diagramId);
            sendShareImage();
            return stored;
          },
          loadPeoplePorts:
            loadPeopleRequests &&
            (async () => (await loadPeopleRequests()).createServerPeopleAccessPorts(diagramId)),
          onManagingEnded: () => void followEndedManaging(),
        });
  /** Whether the person's level lets them change the diagram (TM-03.4), until a save says no (TM-03.5). */
  const isChangeAllowed = (): boolean =>
    controller.endedAccess === null && (access?.allowed.change ?? true);
  /** Why it does not, in words; the build's constant keeps the words out of the static build. */
  const levelReason = (): string | null => {
    if (!isServerMode || isChangeAllowed()) {
      return null;
    }
    return controller.endedAccess === null
      ? peopleMessages.cannotChange
      : peopleMessages.accessEnded[controller.endedAccess];
  };
  function takeAccess() {
    if (access !== null && serverStorage !== null) {
      if (controller.endedAccess !== null && controller.endedAccess !== "lowered") {
        access.end();
        return;
      }
      access.isEnded = false;
      access.level = serverStorage.levelOf(diagramId);
      access.take(serverStorage.accessOf(diagramId));
    }
  }
  /** After a refused save (TM-03.5): the badge and Share follow what the person may do now. */
  async function followEndedAccess(endedAccess: EndedAccess): Promise<void> {
    if (endedAccess !== "lowered") {
      takeAccess();
      return;
    }
    await readAccessAgain();
  }
  async function readAccessAgain(): Promise<void> {
    if (serverStorage === null) {
      return;
    }
    try {
      await serverStorage.readLevel(diagramId);
      takeAccess();
    } catch (error) {
      // Without an answer the editor stays read-only as it is.
      if (storageProblemOf(error) === "not_found") {
        controller.endAccess("gone");
      }
    }
  }
  /** Manage access was refused (TM-07.4): the editor turns to the level that is left. */
  async function followEndedManaging(): Promise<void> {
    // The live connection may have told it first.
    if (serverStorage === null || controller.endedAccess !== null) {
      return;
    }
    try {
      const level = await serverStorage.readLevel(diagramId);
      if (allowedActionsOf(level).change) {
        takeAccess();
      } else {
        controller.endAccess("lowered");
      }
    } catch (error) {
      // Without an answer the next save says it.
      if (storageProblemOf(error) === "not_found") {
        controller.endAccess("gone");
      }
    }
  }
  /** Live editing of the open diagram, for what the port of the controller does not have. */
  let liveSaving = $state.raw<LiveSaving | null>(null);
  /** Who else is here (RT-02), beside it. */
  let presence = $state.raw<DiagramPresence | null>(null);
  /**
   * Presents because the followed person does (RT-08.4): as Present, but the canvas stays with their
   * view in place of fitting the diagram.
   */
  function presentAlong() {
    // What is being typed is kept, as when the button is clicked; presenting is read-only.
    if (isTyping(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
    selection.clear();
    layout.isPresenting = true;
  }
  const controller = provideDiagramStorageController(
    new DiagramStorageController({
      session,
      storage: storage.diagrams,
      files: storage.files,
      fileLinks: storage.fileLinks,
      recoveryDrafts: storage.recoveryDrafts,
      persistence: storage.persistence,
      // Static mode's File menu switch; server mode reads the diagram's setting (DM-03.4).
      isAutosaveOn: () => savingPreferences.isAutosaveOn,
      isServerStorage: isOnServer,
      isSavingAllowed: isChangeAllowed,
      onAccessEnded: (endedAccess) => void followEndedAccess(endedAccess),
      afterServerSave: (savedDiagramId) => noteServerSave(savedDiagramId),
      onFileChanged: (notice) => diagramCommands.tellFileChanged(notice),
      loadFileMerge,
      onMerged: (merged) => {
        if (!isEditorClosed) {
          diagramCommands.tellMerged(merged);
        }
      },
      loadLive:
        serverStorage && loadLive && loadPresence
          ? async (events) => {
              // Without its chunk nobody sees who is here, and the diagram is live all the same.
              const [{ LiveSaving }, presenceModule] = await Promise.all([
                loadLive(),
                loadPresence().catch(() => null),
              ]);
              presence?.close();
              presence = null;
              if (!isEditorClosed && presenceModule !== null) {
                const { DiagramPresence } = presenceModule;
                presence = new DiagramPresence({
                  send: (position) => liveSaving?.sendPosition(position),
                  sendDrawing: (drawn) => liveSaving?.sendDrawing(drawn) ?? false,
                  drawing: layout.presentation,
                  selection,
                  viewport,
                  readPlace: () =>
                    host.isBehindDocs
                      ? "docs"
                      : isEditorCovered
                        ? "other"
                        : layout.shownView === "code"
                          ? "code"
                          : "canvas",
                  presentation: {
                    isPresenting: () => layout.isPresenting,
                    start: presentAlong,
                    stop: () => layout.stopPresenting(),
                  },
                  tell: (message) => {
                    if (!isEditorClosed) {
                      toast(message);
                    }
                  },
                  withCanvas: (show) => withCanvasShown(layout, show),
                  codeSync: codePaneState.sync,
                  readCodeEdits: () => session.liveCore().request("live.read_code_edits", {}),
                  areOtherCursorsShown: () => layout.areOtherCursorsShown,
                });
              }
              const editor = { session, index, selection, expandedTables, discussions };
              liveSaving = new LiveSaving(
                {
                  session,
                  storage: serverStorage,
                  drafts: storage.recoveryDrafts,
                  appVersion,
                  onAdopted: readCodeAgain,
                  onPeople: (message) => presence?.take(message),
                  onDrawings: (message) => presence?.takeDrawings(message),
                  onDiscussions: (message) => discussions?.live.take(message),
                  onProposals: (message) => proposals?.live.take(message),
                  onBatch: (message, isOwn) => presence?.takeBatch(message, isOwn),
                  leaveTypedField,
                  editor,
                  access: {
                    mayChange: isChangeAllowed,
                    endAccess: (endedAccess) => controller.endAccess(endedAccess),
                    regainAccess: () => controller.regainAccess(),
                    showLevel: takeAccess,
                    readAccess: readAccessAgain,
                  },
                },
                events,
              );
              session.onLockedOut = (label, operations) =>
                liveSaving?.noteLockedOut(label, operations);
              return liveSaving;
            }
          : undefined,
    }),
  );
  crashRecovery.attach({
    session,
    controller,
    clientVersion: appVersion,
    onRestored: () => toast(messages.coreCrash.restored),
  });
  // svelte-ignore state_referenced_locally
  const tabLock = new DiagramTabLock(place.rememberedName(diagramId));
  // Presenting makes the diagram read-only for every action, the canvas and paste (CV-20.2).
  // While it is moved to an account nothing changes it either, so no edit is left behind (PG-03.4).
  const isInUseHere = () =>
    !session.isReadOnly && tabLock.isEditingHere && !layout.isPresenting && accountMove === null;
  // Below edit nothing changes it, while Make a copy still works (TM-03.4).
  const isSavingKept = () => isInUseHere() && isChangeAllowed();
  /**
   * View > Read-only (DM-12.9): only this tab looks and changes nothing. It is kept nowhere else, so a
   * reload ends it, and what comes from others or was not saved yet goes on.
   */
  let isTabReadOnly = $state(false);
  function setTabReadOnly(isReadOnly: boolean) {
    const { tabIsReadOnly, readOnlyEnded } = editorMessages.diagramLock;
    isTabReadOnly = isReadOnly;
    announcer.say(isReadOnly ? tabIsReadOnly : readOnlyEnded);
  }
  // A lock leaves saving, tagging a version and unlocking (DM-12.3); the core refuses the rest too.
  // A read-only tab leaves the same.
  const isEditable = () => isSavingKept() && !session.isDiagramLocked && !isTabReadOnly;
  /** Why a locked diagram or a read-only tab changes nothing, in words, or null when neither is so. */
  const lockReason = (): string | null => {
    const { diagramIsLocked, tabIsReadOnly } = editorMessages.diagramLock;
    return session.isDiagramLocked ? diagramIsLocked : isTabReadOnly ? tabIsReadOnly : null;
  };
  // A file from a newer format_version opens read-only, with the core's reason (PG-09.4).
  const readOnlyFileWarning = $derived(newerFileWarning(session.isReadOnly, session.warnings));

  const layout = provideLayoutState(new LayoutState({ rememberedValues }));
  const codePaneState = new CodePaneState(
    sessionCodeSource(session, () => layout.gridStep),
    { onRewritten: (message) => toast.warning(message) },
  );
  session.codeWriter = codePaneState.sync;
  /** The core follows the text in another way once the diagram is live, so the editor asks again. */
  function readCodeAgain() {
    if (codePaneState.isTextReady) {
      void codePaneState.show();
    }
  }
  /** While the code has errors the schema waits, so the two cannot drift apart (CM-04.7). */
  const schemaPause = () =>
    codePaneState.sync.errorCount > 0 ? codeModeMessages.schemaPaused : null;
  // Server mode has no Save as (D2 of the server-saving plan): Export writes the file.
  const openSaveToFile = () => (isOnServer ? layout.openExport() : layout.openSaveAs());
  /** Share where it gives a snapshot link; a DBML link that is too long offers that (CM-11.2). */
  let snapshotShare = $state.raw<{ openDialog: () => Promise<void> } | null>(null);
  const codeActions = new CodeActions(codePaneState.sync, {
    diagramName: () => session.diagramName,
    dialect: () => session.dialect,
    isEditable,
    appAddress: () => new URL(resolve("/"), location.origin).href,
    saveToFile: openSaveToFile,
    snapshotLink: () => snapshotShare?.openDialog ?? null,
  });
  const isSchemaEditable = () => isEditable() && schemaPause() === null;
  const index = provideDiagramIndex(new DiagramIndex());
  const renderCache = new RenderCache();
  // The memory summary (PF-02, D12) measures only while it is on the page and a diagram is open.
  const memoryMonitor = provideMemoryMonitor(
    new MemoryMonitor(
      () => session.readStats(),
      () => renderCache.objects.size,
    ),
  );
  $effect(() => {
    const isMeasuring = layout.isMemorySummaryVisible && session.documentId !== null;
    untrack(() => {
      if (isMeasuring) {
        memoryMonitor.start();
      } else {
        memoryMonitor.stop();
      }
    });
  });
  const passedLimits = $derived(
    layout.isMemorySummaryVisible ? passedMemoryLimits(memoryMonitor.snapshot) : [],
  );
  $effect(() => {
    if (passedLimits.length > 0 && takeSessionWarning()) {
      showMemoryWarning(() => layout.setColumnDisplay("names"), openSaveToFile);
    }
  });
  const selection = provideSelectionState(new SelectionState());
  // svelte-ignore state_referenced_locally
  const viewport = provideViewportState(
    new ViewportState(place.rememberedName(diagramId), null, rememberedValues),
  );
  // svelte-ignore state_referenced_locally
  viewport.opensWhole = isUnchangedTemplateDiagram(diagramId, place, rememberedValues);
  // Also without input here: a change of somebody else, and a view that follows a person.
  $effect(() => {
    void [session.revision, viewport.x, viewport.y, viewport.zoom];
    untrack(() => memoryMonitor.noteActivity());
  });
  const codeJump = new CodeJump(
    codePaneState.sync,
    sessionJumpCanvas({ session, index, selection, viewport, layout }),
  );
  codeJump.followCanvas();
  const details = provideTableDetails(new TableDetails(session));
  const namedEnums = provideDiagramEnums(new DiagramEnums(session));
  const expandedTables = provideExpandedTables(new ExpandedTables());
  const tableSearch = provideTableSearch(
    new TableSearch((query, limit) => session.search(query, limit, "contains")),
  );
  const actions = provideTableActions(
    new TableActions({ session, index, selection, layout, isEditable, schemaPause }),
  );
  const catalog = provideTypeCatalog(new TypeCatalogState());
  const columnActions = provideColumnActions(
    new ColumnActions({ session, index, selection, catalog, namedEnums, isEditable, schemaPause }),
  );
  const indexActions = provideIndexActions(
    new IndexActions({ session, index, selection, isEditable, schemaPause }),
  );
  const relationshipActions = provideRelationshipActions(
    new RelationshipActions({ session, selection, isEditable, schemaPause }),
  );
  const dialectActions = new DialectActions({ session, isEditable, schemaPause });
  // What the Issues panel's one-click fixes read and send (EX-12.5): names from the light index,
  // details through the session, each fix one undoable change.
  const issueFixContext: IssueFixContext = {
    dialect: () => session.dialect as Dialect | "",
    tableName: (tableId) => shownNameOf(index.get(tableId)) || undefined,
    loadedTable: (tableId) => details.table(tableId),
    tableDetail: async (tableId) => {
      const detail = await session.objectDetail(tableId).catch(() => null);
      return detail?.kind === "table" ? detail.table : null;
    },
    applyOperations: (label, operations, editedTableId) =>
      applyEdit({ session, selection, isEditable, schemaPause }, label, operations, editedTableId),
    newId: () => newObjectId(),
    link: (source, target, names) => relationshipActions.link(source, target, names, false, false),
  };
  const notesAndGroups = provideNoteAndGroupActions(
    new NoteAndGroupActions({ session, index, selection, isEditable, schemaPause }),
  );
  const clipboard = provideClipboardActions(
    new ClipboardActions({
      session,
      index,
      selection,
      tables: actions,
      notesAndGroups,
      isEditable,
      schemaPause,
      rememberedValues,
    }),
  );
  /** Discussions (DS-02), which only a server has. */
  const discussions =
    discussionsInEditor && serverStorage !== null
      ? discussionsInEditor.create(
          // svelte-ignore state_referenced_locally
          {
            diagramId,
            diagramPath: place.diagramPath(diagramId),
            // With autosave off only Save saves, and the server says that it has no such object.
            whenStored: async () => {
              if (controller.savesBeforeLeaving) {
                await controller.saveBeforeLeaving();
              }
            },
          },
          {
            layout,
            selection,
            index,
            isIndexLoaded: () => documentVersion > 0 && documentVersion === session.openCount,
            level: () => (access?.isEnded ? "view" : (access?.level ?? null)),
            isAccessEnded: () => access?.isEnded ?? false,
            canvas: () => canvas,
            whenCanvasShown: (then) => void withCanvasShown(layout, then),
          },
        )
      : null;
  if (discussionsInEditor) {
    $effect(() => {
      const isOtherAccount = liveSaving?.signedOut === "other_account";
      untrack(() => discussions?.followAccount(isOtherAccount));
    });
    discussions?.followDiagram(() => (controller.status === "ready" ? session.openCount : null));
  }
  /** Proposals of programs (PR-02), which only a server has. */
  const proposals =
    proposalsInEditor && serverStorage !== null
      ? // svelte-ignore state_referenced_locally
        proposalsInEditor.create(diagramId, {
          layout,
          level: () => (access?.isEnded ? "view" : (access?.level ?? null)),
          isAccessEnded: () => access?.isEnded ?? false,
          changeReview: () => changeReview,
          versionAddress: (versionId) => place.versionPath(diagramId, versionId),
          applyingEditor: proposalsInEditor.applyingInEditor({
            liveSaving: () => liveSaving,
            controller,
            saveDiagram: async () =>
              saveForVersion((await loadVersionHistoryState()).saveBeforeTagging),
            isIndexLoaded: () => documentVersion === session.openCount,
            stepNotes: { add: (undoStep, note) => stepNotes.add(undoStep, note) },
            say: (text) => session.announcer.say(text),
          }),
        })
      : null;
  if (proposalsInEditor) {
    $effect(() => {
      const isOtherAccount = liveSaving?.signedOut === "other_account";
      untrack(() => proposals?.followAccount(isOtherAccount));
    });
    proposals?.followDiagram(() => (controller.status === "ready" ? session.openCount : null));
  }
  /** The assistant (AI-01), which only a server has, and only while its admin has it on. */
  const assistant =
    assistantInEditor && serverStorage !== null
      ? // svelte-ignore state_referenced_locally
        assistantInEditor.create(diagramId, {
          layout,
          // The level is known once the document is open.
          mayEdit: () => documentVersion > 0 && isChangeAllowed(),
          isSaved: () => (access?.level ?? null) !== null,
          tableCount: () => index.tables.length,
          selectedTableIds: () => exportSelectedTableIds,
          whenStored: async () => {
            // With autosave off only Save saves, and there is no revision until then.
            if (controller.savesBeforeLeaving) {
              await controller.saveBeforeLeaving();
            }
            return savedRevision();
          },
          changeReview: () => changeReview,
          readDiagram: async () => {
            await session.whenEditsSettle();
            return session.serialize({ markSaved: false });
          },
          followDiagram: (listener) => {
            // Opening it again tells the history only.
            const stops = [session.onChange(listener), session.onHistory(listener)];
            return () => stops.forEach((stop) => stop());
          },
          arrange: async (objects, undoLabel) => {
            await session.whenEditsSettle();
            if (!isEditable()) {
              throw new Error(messages.tableEditing.notChanged);
            }
            const isMoved = await session.layOutDiagram(undoLabel, layout.gridStep, objects);
            if (isMoved) {
              await tick();
              // As after Reset all positions (CV-05.2).
              void withCanvasShown(layout, () => commands.run("view.fitToView"));
            }
            return isMoved;
          },
          undoHistory: {
            nextSteps: () => session.history,
            follow: (listener) => session.onHistory(listener),
            undo: async (step) => {
              // Typed code that goes out now is a later step, and an undo can be on its way already.
              await session.whenEditsSettle();
              const { history } = diagramCommands;
              const isNext = session.history.undoStep === step && !session.isOwnChangePending;
              if (isNext && history?.canUndo()) {
                await history.undo();
              }
            },
          },
        })
      : null;
  if (assistantInEditor) {
    $effect(() => {
      const isOtherAccount = liveSaving?.signedOut === "other_account";
      untrack(() => assistant?.followAccount(isOtherAccount));
    });
    assistant?.followDiagram();
    $effect(() => {
      if (controller.status === "not_found") {
        untrack(() => void assistant?.forgetGoneDiagram());
      }
    });
    onDestroy(() => assistant?.close());
  }
  const canvas = provideCanvasState(
    new CanvasState({
      findDiscussMenuItem: discussions?.findMenuItem,
      openIssues: () => layout.showRightPanelTab("issues"),
      // A note added here opens for writing, as in the design preview (SN-01).
      addNoteAt: (position) => void addNoteForWriting(position),
      toggleTableCollapsed: (tableId) => {
        const table = renderCache.objects.get(tableId);
        if (table?.kind === "table") {
          void actions.setTablesCollapsed([tableId], !table.collapsed);
        }
      },
      toggleTableLocked: (tableId) => {
        const table = renderCache.objects.get(tableId);
        if (table?.kind === "table") {
          void actions.setTablesLocked([tableId], !table.locked);
        }
      },
      // Opens its group's folder if it is closed and scrolls to it (NV-02.3).
      revealTableInList: (tableId) => {
        selection.select(tableId);
        layout.showLeftPanelTab("tables");
        expandedTables.reveal(tableId);
      },
      showTableInCode: (tableId) => codeJump.showInCode(tableId),
      // The canvas view sets the resize handlers, which keep the gesture's box until the core
      // answers.
      showTableBox: () => {},
      resizeTable: async () => {},
      fitTableWidth: () => {},
      stepTableWidth: () => {},
      viewTableDocs: isKeptNowhere
        ? undefined
        : (tableId) => {
            const table = index.get(tableId);
            if (table) {
              const { name, schema_name: schemaName } = table;
              // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
              void goto(docsTableAddress(docsAddress, { schemaName, name }));
            }
          },
      editColumn: (tableId, columnId) => {
        selection.select(tableId);
        layout.showLeftPanelTab("tables");
        selection.selectColumn(tableId, columnId);
        columnActions.columnNameToFocus = columnId;
      },
      selectColumn: (tableId, columnId) => selection.selectColumn(tableId, columnId),
      selectRelationship: (relationshipId) => selection.selectRelationship(relationshipId),
      bendRelationship: (relationshipId, bend) => relationshipActions.setBend(relationshipId, bend),
      shapeRelationshipLine: (relationshipId, route) =>
        relationshipActions.setRoute(relationshipId, route),
      // The canvas view sets the menu handler, which places the menu at the pointer, the
      // group move, note selection and note resize gestures, and scrolling at the view's edge.
      openRelationshipMenu: () => {},
      startGroupMove: () => {},
      selectNote: () => {},
      startNoteResize: () => {},
      scrollAtEdgeDuring: () => {},
      stopScrollAtEdge: () => {},
      diagramPointAt: (pointer) => ({ x: pointer.clientX, y: pointer.clientY }),
    }),
  );

  /** Adds a note, selects it and opens it for writing, as the design preview does (SN-01). */
  async function addNoteForWriting(position: { x: number; y: number }): Promise<void> {
    const noteId = await notesAndGroups.addNoteAt(position);
    if (noteId) {
      selection.select(noteId);
      canvas.noteToEdit = noteId;
    }
  }

  // Save to account (PG-03), for the diagrams a server's playground keeps in this browser.
  const canSaveToAccount = loadSaveToAccount !== undefined && !isOnServer && !isKeptNowhere;
  let accountMove = $state.raw<{ isBackFromSigningIn: boolean } | null>(null);
  let SaveToAccount = $state.raw<Awaited<ReturnType<NonNullable<typeof loadSaveToAccount>>> | null>(
    null,
  );

  async function saveToAccount({ isBackFromSigningIn = false } = {}) {
    if (loadSaveToAccount === undefined || accountMove !== null) {
      return;
    }
    const labels = editorMessages.saveToAccount;
    if (!diagramCommands.canKeep()) {
      toast.error(labels.notSaved, {
        description: tabLock.isEditingHere ? messages.saving.readOnly : messages.tabLock.message,
      });
      return;
    }
    // The offer's draft goes with the browser's copy, so it is answered before.
    if (controller.recoveryDraft !== null) {
      toast.error(labels.notSaved, { description: labels.recoverFirst });
      return;
    }
    accountMove = { isBackFromSigningIn };
    try {
      SaveToAccount = await loadSaveToAccount();
    } catch {
      accountMove = null;
      toast.error(labels.notSaved, { description: messages.accountPages.unreachable });
    }
  }

  let isSettingsOpen = $state(false);
  /**
   * The place Save as used last (PG-11.2) and where new diagrams are saved (PG-11.4), remembered in
   * this browser.
   */
  const savingPreferences = new SavingPreferences(rememberedValues);
  /** Optimized view (CV-25.1), remembered in this browser; Preferences shows it in both modes. */
  const viewPreferences = new ViewPreferences(rememberedValues);
  let isPreferencesOpen = $state(false);
  let isShortcutsSheetOpen = $state(false);
  let isAboutDialogOpen = $state(false);
  let isCommandPaletteOpen = $state(false);
  const restoreSteps = new RestoreSteps();
  const stepNotes = new StepNotes(() => session.openCount);
  const diagramCommands = createDiagramCommands({
    controller,
    session,
    startSession: startShortSession,
    gridStep: () => layout.gridStep,
    diagrams: storage.diagrams,
    diagramsCreatedIn:
      serverStorage === null ? undefined : (teamId) => serverStorage.creatingIn(teamId),
    files: storage.files,
    handOff,
    // svelte-ignore state_referenced_locally
    diagramId,
    isReadOnly: () => !isEditable(),
    isSavingKept,
    isCopyAllowed: () => isInUseHere() && (access?.allowed.makeCopy ?? true),
    levelReason,
    openSettings: () => (isSettingsOpen = true),
    openSaveAs: () => layout.openSaveAs(),
    openMakeCopy: () => void openMakeCopy(),
    closeSaveAs: () => layout.closeSaveAs(),
    rememberSavePlace: (choice) => savingPreferences.update({ lastSavePlace: choice.place }),
    openDiagram: (copyId, openOptions) => {
      // SV-06.10's Save as a copy: the copy holds this tab's changes, so leaving asks nothing.
      if (openOptions?.isLeavingChanges) {
        isLeaveConfirmed = true;
      }
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      return goto(place.diagramPath(copyId));
    },
    now: currentTimeIso,
    nameOfUser: (userId) => liveSaving?.nameOf(userId) ?? null,
    restoreSteps,
    stepNotes,
    viewMergedChanges: (before) => void compareWithBeforeMerge(before),
    place,
    isOnServer,
  });
  // Server mode (DM-01.6): a thumbnail after saves, rendered and uploaded by an uploader loaded
  // with the first save, so the static build never loads it.
  let thumbnailUploader: ThumbnailUploader | null = null;
  let thumbnailUploaderLoading: Promise<ThumbnailUploader> | null = null;
  let isEditorClosed = false;

  /** The server's revision that the document in the core is; null while it has something else (PF-04.3). */
  function savedRevision(): number | null {
    if (liveSaving?.isInUse) {
      return liveSaving.documentRevision;
    }
    return controller.isDocumentSaved ? (serverStorage?.revisionOf(diagramId) ?? null) : null;
  }

  function loadThumbnailUploader(): Promise<ThumbnailUploader> {
    thumbnailUploaderLoading ??= Promise.all([
      import("#lib/features/thumbnails/thumbnail-uploader.ts"),
      import("#lib/features/thumbnails/diagram-thumbnail-image.ts"),
    ]).then(([{ ThumbnailUploader }, { renderDiagramThumbnail }]) => {
      const uploader = new ThumbnailUploader({
        render: (steps) =>
          renderDiagramThumbnail({
            session,
            index,
            steps,
            whenSaved: () => controller.waitForSaves(),
            savedRevision,
            canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
          }),
        upload: async (revision, image) => {
          await serverStorage?.uploadThumbnail(diagramId, revision, image);
        },
      });
      if (isEditorClosed) {
        uploader.stop();
      }
      thumbnailUploader = uploader;
      return uploader;
    });
    return thumbnailUploaderLoading;
  }

  let shareImageLoading: Promise<ShareImageSender> | null = null;

  /**
   * Sends the image of a public diagram as it is saved (SH-04.2). What draws it is loaded with the
   * first one and has its own core session, so leaving the editor does not stop it.
   */
  function sendShareImage() {
    if (
      serverStorage === null ||
      loadShareImage === undefined ||
      serverStorage.accessOf(diagramId)?.visibility !== "public"
    ) {
      return;
    }
    shareImageLoading ??= loadShareImage().then(({ createShareImageSender }) =>
      createShareImageSender({
        storage: serverStorage,
        diagramId,
        canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
      }),
    );
    shareImageLoading
      .then((sender) => sender.request())
      // The next save loads it again (SH-04.5).
      .catch(() => (shareImageLoading = null));
  }

  /**
   * After each server save, and while live when it is this person's turn (RT-07.8): its thumbnail,
   * with the revision the server answered (DM-01.6).
   */
  function noteServerSave(savedDiagramId: string) {
    const revision = serverStorage?.revisionOf(savedDiagramId) ?? null;
    if (savedDiagramId !== diagramId || revision === null) {
      return;
    }
    // A diagram opened from a file can be shared from its first save on.
    takeAccess();
    void loadThumbnailUploader()
      .then((uploader) => uploader.saved(revision))
      .catch(() => undefined);
    sendShareImage();
  }

  /** Whether a thumbnail waits or renders, so leaving inside the app finishes it first. */
  function hasThumbnailWork(): boolean {
    return (
      liveSaving?.hasPicturesToSend ||
      (thumbnailUploaderLoading !== null && (thumbnailUploader?.hasPendingWork ?? true))
    );
  }

  /** Before leaving: the last save's thumbnail is rendered while the session is still open. */
  async function finishThumbnail() {
    liveSaving?.finishPictures();
    if (!thumbnailUploaderLoading) {
      return;
    }
    try {
      await (await thumbnailUploaderLoading).flush();
    } catch {
      // A thumbnail never keeps the editor from closing (DM-01.6).
    }
  }

  // Version history (VH-01, VH-02, VH-04) over the build's version storage. Its classes, like its dialogs,
  // are loaded when versions are first needed, so they are not part of the first load.
  let versionHistory = $state.raw<VersionHistoryState | null>(null);
  let versionHistoryLoading: Promise<VersionHistoryState> | null = null;
  let versionDialog = $state.raw<VersionDialog | null>(null);
  /** The dialogs are loaded when one is first opened, and then stay on the page. */
  let areVersionDialogsNeeded = $state(false);
  const isHistoryShown = $derived(
    controller.status === "ready" &&
      layout.isRightPanelOpen &&
      layout.rightPanelTab === "history" &&
      !layout.isPresenting,
  );

  /** Why versions cannot be restored or deleted here, or null when they can. */
  const versionsReadOnlyReason = (): string | null => taggingRefusal() ?? lockReason();

  /** Why no version can be tagged here, or null when one can, on a locked diagram too (DM-12.3). */
  function taggingRefusal(): string | null {
    if (controller.status !== "ready") {
      return messages.editorStates.loading;
    }
    if (accountMove !== null) {
      return editorMessages.saveToAccount.saving;
    }
    return (
      readOnlyFileWarning ??
      levelReason() ??
      (tabLock.isEditingHere ? null : messages.tabLock.message)
    );
  }

  type SaveBeforeTagging = Awaited<ReturnType<typeof loadVersionHistoryState>>["saveBeforeTagging"];

  /** Saves what is unsaved, for a version of it: null once saved, otherwise why not, in words. */
  const saveForVersion = (saveBeforeTagging: SaveBeforeTagging) =>
    saveBeforeTagging({
      controller,
      askSaveAs,
      reportSaveResult: diagramCommands.reportSaveResult,
      isOnServer,
    });

  function openVersionHistory(): Promise<VersionHistoryState> {
    versionHistoryLoading ??= loadVersionHistoryState()
      .then(({ VersionHistoryState, saveBeforeTagging, replaceWithVersion }) => {
        const state = new VersionHistoryState({
          diagramId,
          openStorage: storage.versions,
          saveDiagram: () => saveForVersion(saveBeforeTagging),
          readOnlyReason: versionsReadOnlyReason,
          taggingRefusal,
          reportConflict: (error) => controller.reportVersionConflict(error),
          replaceDocument: (documentText, { versionName, versionBefore }) =>
            replaceWithVersion(
              {
                session,
                controller,
                onReplaced: () => {
                  restoreSteps.restored(versionBefore);
                  selection.clear();
                  // An earlier switch's report is about columns that are not here any more.
                  dialectActions.switchReport = null;
                },
                reportSaveResult: diagramCommands.reportSaveResult,
              },
              documentText,
              versionName,
            ),
          isOnServer,
        });
        if (isEditorClosed) {
          state.close();
        }
        versionHistory = state;
        return state;
      })
      .catch((error: unknown) => {
        versionHistoryLoading = null;
        throw error;
      });
    return versionHistoryLoading;
  }

  // The list is read each time the History tab is shown, so it has what another browser tagged.
  $effect(() => {
    if (!isHistoryShown) {
      return;
    }
    untrack(() => {
      openVersionHistory()
        .then((state) => state.load())
        .catch(() => toast.error(editorMessages.versionHistory.notLoaded));
    });
  });

  function openVersionDialog(dialog: VersionDialog) {
    areVersionDialogsNeeded = true;
    versionDialog = dialog;
  }

  /** Resolves the wait for Save as, which opens over a Tag a version that waits (VH-01.2). */
  let noteSaveAsClosed: (() => void) | null = null;

  function askSaveAs(): Promise<void> {
    layout.openSaveAs();
    return new Promise((resolveClosed) => {
      noteSaveAsClosed = resolveClosed;
    });
  }

  $effect(() => {
    if (!layout.isSaveAsDialogOpen) {
      noteSaveAsClosed?.();
      noteSaveAsClosed = null;
    }
  });

  /**
   * Runs one change of the versions for its dialog, which closes once it worked; otherwise it
   * stays open and says the answered problem.
   */
  async function changeVersions(
    change: (state: VersionHistoryState) => Promise<string | null>,
    doneMessage: string,
  ): Promise<string | null> {
    let state: VersionHistoryState;
    try {
      state = await openVersionHistory();
    } catch {
      return editorMessages.versionHistory.notLoaded;
    }
    const problem = await change(state);
    if (problem === null) {
      versionDialog = null;
      toast(doneMessage);
    }
    return problem;
  }

  const tagVersion = (input: VersionInput) =>
    changeVersions((state) => state.tag(input), editorMessages.versionHistory.tagged(input.name));
  const deleteVersion = (version: VersionSummary) =>
    changeVersions(
      (state) => state.remove(version),
      editorMessages.versionHistory.deleted(version.name),
    );

  const restoreVersion = (version: VersionSummary, isCurrentTaggedFirst: boolean) =>
    changeVersions(
      (state) => state.restore(version, isCurrentTaggedFirst),
      editorMessages.versionHistory.restored(version.name),
    );

  /**
   * The version a version's page asked to restore (`?restore=`, VH-04.1), until the question is
   * asked: once the diagram can be changed here, so after Edit here while another tab has it open,
   * and after the recovery offer is answered, since restoring saves.
   */
  let versionIdToRestore = $state<string | null>(null);
  let isTakingOverEditing = $state(false);
  $effect(() => {
    const versionId = versionIdToRestore;
    if (
      versionId === null ||
      versionsReadOnlyReason() !== null ||
      isTakingOverEditing ||
      controller.recoveryDraft !== null
    ) {
      return;
    }
    untrack(() => {
      versionIdToRestore = null;
      void askToRestore(versionId);
    });
  });

  async function askToRestore(versionId: string): Promise<void> {
    const labels = editorMessages.versionHistory;
    let state: VersionHistoryState;
    try {
      state = await openVersionHistory();
    } catch {
      toast.error(labels.notLoaded);
      return;
    }
    const found = await state.find(versionId);
    if (isEditorClosed) {
      return;
    }
    if (typeof found === "string") {
      toast.error(found);
    } else if (found !== null) {
      openVersionDialog({ kind: "restore", version: found });
    } else {
      toast.error(isOnServer ? labels.versionNotFoundOnServerTitle : labels.versionNotFoundTitle, {
        description: isOnServer ? labels.versionNotFoundOnServerText : labels.versionNotFoundText,
      });
    }
  }

  /**
   * Takes `?restore=`, `?compare=`, `?move=` and `?recover=` off the address, so a reload asks for nothing, and
   * returns the versions' ids.
   */
  function takeRequestedVersionIds(): { toRestore: string | null; toCompare: string | null } {
    const address = new URL(page.url.href);
    const toRestore = address.searchParams.get(restoreSearchParameter);
    const toCompare = address.searchParams.get(compareSearchParameter);
    const isMoveNamed = address.searchParams.has(moveSearchParameter);
    const isRecoverNamed = address.searchParams.has(recoverSearchParameter);
    if (toRestore !== null || toCompare !== null || isMoveNamed || isRecoverNamed) {
      address.searchParams.delete(recoverSearchParameter);
      address.searchParams.delete(moveSearchParameter);
      address.searchParams.delete(restoreSearchParameter);
      address.searchParams.delete(compareSearchParameter);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      replaceState(address, page.state);
    }
    return { toRestore, toCompare };
  }

  /**
   * The version compare mode was opened with (VH-05), over the editor, which stays as it was behind
   * it, out of reach. It starts against the open diagram; other sides are chosen in it (VH-08.2).
   */
  type ComparedVersion = {
    summary: VersionSummary;
    CompareMode: Awaited<ReturnType<typeof loadCompareMode>>["default"];
    history: VersionHistoryState;
    readSide: (side: CompareSide) => Promise<ArrayBuffer | string>;
  };
  let comparedVersion = $state.raw<ComparedVersion | null>(null);
  /** Whether the open diagram is a side: compare mode closes when it is opened again or taken over. */
  let isCurrentCompared = $state(true);
  const openDiagramNow = () => ({
    openCount: session.openCount,
    wasEditingHere: tabLock.isEditingHere,
  });
  /** What the open diagram was when compare mode read it last. */
  let comparedDiagram = $state.raw({ openCount: 0, wasEditingHere: false });
  /** From a version's page: a link's log waits until compare mode is left. */
  let isCompareRequested = $state(page.url.searchParams.has(compareSearchParameter));
  let lastCompareRequest = 0;

  /** Compare with current (VH-02.3, VH-03.1), also where the diagram cannot be changed. */
  const compareWithCurrent = (versionId: string): Promise<void> =>
    openCompareMode((history) => history.readForComparison(versionId));

  /** View after a merge (PG-19.2): the diagram from before is compared like a version, which it is not. */
  const compareWithBeforeMerge = (before: ArrayBuffer): Promise<void> =>
    openCompareMode(async () => ({
      summary: {
        id: "before-merge",
        name: messages.fileChanged.beforeMerge,
        note: "",
        taggedAt: currentTimeIso(),
        revision: null,
        author: null,
      },
      bytes: before,
    }));

  async function openCompareMode(
    readOlderSide: (history: VersionHistoryState) => Promise<LoadedVersion | string>,
  ): Promise<void> {
    lastCompareRequest += 1;
    const compareRequest = lastCompareRequest;
    const isDropped = () => isEditorClosed || compareRequest !== lastCompareRequest;
    try {
      const [history, { default: CompareMode }] = await Promise.all([
        openVersionHistory(),
        loadCompareMode(),
      ]);
      const version = await readOlderSide(history);
      if (isDropped()) {
        return;
      }
      if (typeof version === "string") {
        toast.error(version);
        return;
      }
      // From a version's page the list was never asked for.
      void history.load();
      const readSide = async (side: CompareSide) => {
        try {
          if (side.kind === "current") {
            comparedDiagram = openDiagramNow();
            return await controller.readOpenDocument();
          }
          if (side.versionId === version.summary.id) {
            return version.bytes;
          }
          const otherVersion = await history.readForComparison(side.versionId);
          return typeof otherVersion === "string" ? otherVersion : otherVersion.bytes;
        } catch {
          return editorMessages.versionHistory.compare.failed;
        }
      };
      isCurrentCompared = true;
      comparedDiagram = openDiagramNow();
      comparedVersion = { summary: version.summary, CompareMode, history, readSide };
    } catch {
      if (!isDropped()) {
        toast.error(editorMessages.versionHistory.compare.failed);
      }
    } finally {
      isCompareRequested = false;
    }
  }

  async function exitCompare(): Promise<void> {
    const versionId = comparedVersion?.summary.id;
    comparedVersion = null;
    await tick();
    const versionRow = document.getElementById(`version-row-${versionId}`);
    if (versionRow) {
      versionRow.focus();
      return;
    }
    // Compare mode was opened by View after a merge, whose message is gone.
    const canvasRegion = document.querySelector<HTMLElement>("[data-editor-region=canvas]");
    if (canvasRegion) {
      focusRegion(canvasRegion);
    }
  }

  // The diagram behind compare mode was opened again (a core restart, a conflict's Reload) or
  // another tab took the editing over: the comparison is no longer with what is open here. Two
  // versions stay as they are.
  $effect(() => {
    if (comparedVersion === null || !isCurrentCompared) {
      return;
    }
    const labels = editorMessages.versionHistory.compare;
    let reason: string;
    if (controller.status !== "ready" || session.openCount !== comparedDiagram.openCount) {
      reason = labels.closedByReopening;
    } else if (comparedDiagram.wasEditingHere && !tabLock.isEditingHere) {
      reason = labels.closedByTakeOver;
    } else {
      return;
    }
    untrack(() => {
      void exitCompare();
      toast(reason);
    });
  });

  /** Changes seen before they are applied (AI-08), handed over by `changeReview.show`. */
  const changeReview = new ChangeReviewState({
    session,
    gridStep: () => layout.gridStep,
    openDiagram: () =>
      controller.status === "ready"
        ? { openCount: session.openCount, isEditingHere: tabLock.isEditingHere }
        : null,
    isCanvasCovered: () => comparedVersion !== null || layout.isPresenting || host.isBehindDocs,
    changeRefusal: () => versionsReadOnlyReason() ?? schemaPause(),
    showApplied: (answer) => showWhatIsNew(answer, index, viewport),
    tellClosed: (reason) => toast(reason),
  });
  changeReview.followEditor();
  onDestroy(() => changeReview.stop());
  if (offerReviewHook) {
    onDestroy(offerReviewHook(changeReview.show));
  }
  /** Whether a screen of its own is over the editor, whose keys and dialogs then wait. */
  const isEditorCovered = $derived(comparedVersion !== null || changeReview.screen !== null);

  /** What compare mode offers; the version it was opened with also before the list has come. */
  const versionsToCompare = $derived.by(() => {
    if (comparedVersion === null) {
      return [];
    }
    const { history, summary } = comparedVersion;
    return history.versions.some(({ id }) => id === summary.id)
      ? history.versions
      : [summary, ...history.versions];
  });

  /** File > Import (IM-01): read and applied by the editor's own core session. */
  const importSource = createEditorImportSource({
    session,
    layout,
    index,
    viewport,
    startSession: startShortSession,
  });
  const importFlow = new ImportFlow(importSource);
  // An offer to bring changes back is answered before anything fills the diagram.
  offerAgentTools({
    name: "diagram",
    isShown: () => controller.status === "ready" && !host.isBehindDocs && !isKeptNowhere,
    isFillable: () =>
      isSchemaEditable() &&
      controller.recoveryDraft === null &&
      documentVersion === session.openCount &&
      index.entries.size === 0 &&
      namedEnums.enums.length === 0,
    // Also while the code has errors and on a locked diagram: the review opens then, and says why
    // Apply is off.
    isChangeable: () =>
      taggingRefusal() === null &&
      controller.recoveryDraft === null &&
      comparedVersion === null &&
      !layout.isPresenting,
    dialect: () => controller.dialect as Dialect,
    reader: session,
    importSource,
    changeReview,
    reportReading: reportLinkReading,
  });
  /** The open diagram with its unsaved changes, for the docs and the data dictionary. */
  const readOpenDiagram = async (options?: { waitsForCode: boolean }): Promise<Diagram> =>
    JSON.parse(new TextDecoder().decode(await controller.readOpenDocument(options)));
  /** File > Export (EX-01): written by the editor's own core session. */
  const exportSource = createEditorExportSource({
    session,
    index,
    canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
    readDocument: () => readOpenDiagram(),
    // Private too while it is not saved there, or this person has no part in it any more.
    isPrivateOnServer: () =>
      serverStorage !== null &&
      (access?.isEnded === true || serverStorage.accessOf(diagramId)?.visibility !== "public"),
    staticAppAddress,
  });
  const exportGroups = $derived(
    index.groups.map((group) => ({
      id: group.id,
      name: group.name,
      tableCount: index.tableCountOf(group.id),
    })),
  );
  const exportSelectedTableIds = $derived(
    selection.selectedIds.filter((id) => index.get(id)?.kind === "table"),
  );

  /** Edit > Take to your AI (AI-10): the text for a chat, written by the editor's own core session. */
  const takeToAi = new TakeToAiOpening();
  const takeToAiSource: TakeToAiSource = {
    get dialect() {
      return controller.dialect as Dialect;
    },
    readSchema: (scope) => schemaWithIds(session, scope),
  };
  /** The chat's answer goes to the review of changes, or to Import when it is SQL or DBML. */
  const answerPorts: AnswerPorts = {
    readDiagram: () => readOpenDiagram(),
    review: async (request) => {
      const outcome = await changeReview.show({ ...request, onShown: takeToAi.close });
      if (outcome.outcome === "closed" && !host.isBehindDocs) {
        // The review gives the focus back first, and then the dialog takes it.
        await tick();
        void takeToAi.open();
      }
      return outcome;
    },
    openImport: (text) => {
      if (!mayImport()) {
        return false;
      }
      takeToAi.close();
      layout.openImport();
      void importFlow.readPastedText(text);
      return true;
    },
  };
  const selectionToTake = $derived(selectionToTakeOf(selection.selectedIds, index));

  const commands = provideCommandRegistry(new CommandRegistry());
  // Help > Install app (PG-18.6), which the build for a server does not have.
  let appToInstall: EditorCommand | undefined;
  if (!isServerMode) {
    const installApp = new InstallApp();
    appToInstall = installAppCommand(installApp);
    onMount(() => installApp.follow());
  }
  const editorCommandList = createEditorCommands({
    diagramCommands,
    actions,
    columnActions,
    relationshipActions,
    indexActions,
    clipboard,
    notesAndGroups,
    addNoteForWriting: (position) => void addNoteForWriting(position),
    lineTableIds: (relationshipId) => {
      const line = renderCache.objects.get(relationshipId);
      return line?.kind === "relationship" ? [line.from.table_id, line.to.table_id] : [];
    },
    setCommentsShown: (isShown) => void setCommentsShown(isShown),
    openShortcutsSheet: () => (isShortcutsSheetOpen = true),
    openTour: () => window.open(resolve("/tour"), "_blank", "noopener"),
    installAppCommand: appToInstall,
    openAboutDialog: () => (isAboutDialogOpen = true),
    openPreferences: () => (isPreferencesOpen = true),
    openFromDevice,
    openFromBrowser: () => void openFromBrowser(),
    takeToAi: () => void takeToAi.open(),
    tagVersion: () => openVersionDialog({ kind: "tag" }),
    diagramLock: { isLocked: () => session.isDiagramLocked, isOffered: isChangeAllowed },
    tabReadOnly: {
      isOn: () => isTabReadOnly,
      toggle: () => setTabReadOnly(!isTabReadOnly),
      isOffered: isChangeAllowed,
    },
    autosave: {
      isOn: () => savingPreferences.isAutosaveOn,
      toggle: () => savingPreferences.update({ isAutosaveOn: !savingPreferences.isAutosaveOn }),
    },
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    closeDiagram: () => void goto(place.listPath),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    startNewDiagram: () => void goto(newDiagramAddress(place.listPath)),
    canvas,
    index,
    layout,
    selection,
    viewport,
    saveToAccount: canSaveToAccount ? () => void saveToAccount() : undefined,
    isEditable,
    schemaPause,
    isOnServer,
    hasOtherDiagrams: !isKeptNowhere,
  });
  const codeCommands = createCodeCommands(codeActions);
  const discussionCommands = discussions?.commands ?? [];
  const proposalCommands = proposals?.commands ?? [];
  const assistantCommands = assistant?.commands ?? [];
  if (isOnServer && loadPresence) {
    commands.register(otherCursorsCommand(layout));
  }
  commands.register(
    ...editorCommandList,
    ...codeCommands,
    ...discussionCommands,
    ...proposalCommands,
    ...assistantCommands,
  );
  if (!isKeptNowhere) {
    commands.register({
      id: "view.docs",
      label: editorMessages.docs.open,
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      run: () => void goto(docsAddress),
    });
  }

  // The command palette (NV-03.1) lists the design preview's view actions first, with its
  // labels, then every other menu command that can run now.
  const paletteLabels = messages.commandPalette.actions;
  /** Registry commands the palette lists in its own place, with the preview's labels. */
  const paletteLeadCommandIds = new Set<string>([
    "view.present",
    "view.focusMode",
    "view.zoomToSelection",
    "view.collapseAllTables",
    "view.expandAllTables",
  ]);

  function commandAction(commandId: CommandId, label?: string): PaletteAction[] {
    const command = commands.find(commandId);
    if (!command?.run || !(command.isAvailable?.() ?? true)) {
      return [];
    }
    return [
      {
        key: `command:${commandId}`,
        label: label ?? command.label,
        shortcut: command.shortcut,
        run: () => commands.run(commandId),
      },
    ];
  }

  const paletteActions = $derived<PaletteAction[]>([
    ...commandAction("view.present", paletteLabels.present),
    ...commandAction("view.focusMode"),
    {
      key: "columns-all",
      label: paletteLabels.columnsAll,
      run: () => layout.setColumnDisplay("all"),
    },
    {
      key: "columns-keys",
      label: paletteLabels.columnsKeys,
      run: () => layout.setColumnDisplay("keys"),
    },
    {
      key: "columns-names",
      label: paletteLabels.columnsNames,
      run: () => layout.setColumnDisplay("names"),
    },
    {
      key: "labels-none",
      label: paletteLabels.labelsNone,
      run: () => layout.setLineLabels("none"),
    },
    {
      key: "labels-kind",
      label: paletteLabels.labelsKind,
      run: () => layout.setLineLabels("kind"),
    },
    {
      key: "labels-name",
      label: paletteLabels.labelsName,
      run: () => layout.setLineLabels("name"),
    },
    ...commandAction("view.otherCursors"),
    ...(presence?.followActions() ?? []),
    ...commandAction("view.zoomToSelection"),
    ...(isEditable()
      ? [
          {
            key: "reset-positions",
            label: messages.resetAllPositions,
            run: () => (layout.isResetPositionsDialogOpen = true),
          },
        ]
      : []),
    ...commandAction("view.collapseAllTables", messages.collapseAllCanvasTables),
    ...commandAction("view.expandAllTables", messages.expandAllCanvasTables),
    ...commandActions(codeCommands),
    ...commandActions(editorCommandList, paletteLeadCommandIds),
    ...commandActions(discussionCommands),
    ...commandActions(proposalCommands),
    ...commandActions(assistantCommands),
    ...commandAction("view.docs"),
  ]);
  const heldPaletteTables = heldWhile<PaletteTable[]>(
    () => isEditorCovered,
    () =>
      index.tables.map((table) => ({
        id: table.id,
        name: shownNameOf(table),
        columnCount: table.column_count,
      })),
  );
  const paletteTables = $derived(heldPaletteTables.current);
  /** How many columns the palette lists for a search, as the preview does. */
  const paletteColumnLimit = 10;
  /**
   * Columns for a palette search, from the core: `table.column` contains the search, in diagram
   * order (NV-03.1). The core lists matching tables too, so asking for one more result per table
   * still leaves room for every column the palette shows.
   */
  const findPaletteColumns: PaletteColumnFinder = async (search) => {
    const matches = await session
      .search(search, index.tables.length + paletteColumnLimit, "qualified")
      .catch(() => []);
    return matches
      .filter((match) => match.kind === "column")
      .slice(0, paletteColumnLimit)
      .map((match) => ({
        id: match.id,
        tableId: match.table_id,
        tableName: shownNameOf(index.get(match.table_id)),
        name: match.name,
        type: match.column_type ?? "",
      }));
  };

  /** What the page says in place of the editor when the diagram could not be opened. */
  const openingProblem = $derived.by(() => {
    if (controller.status === "loading") {
      return null;
    }
    const labels = messages.editorStates;
    if (controller.status !== "not_found") {
      return { title: labels.failedTitle, text: controller.loadProblem };
    }
    return isOnServer
      ? { title: labels.notFoundOnServerTitle, text: labels.notFoundOnServerText }
      : { title: labels.notFoundTitle, text: labels.notFoundText };
  });

  const diagramName = $derived(
    controller.status === "ready" ? controller.diagramName : messages.editorTitle(diagramId),
  );

  /**
   * The core's issues, each pointed at the first table it names and listed table by table
   * (EX-12.2), after the last dialect switch's columns without an exact match (DB-14.2), as the
   * design preview lists them.
   */
  const heldIssues = heldWhile(
    () => isEditorCovered,
    (): PanelIssue[] => {
      const entries = index.entries;
      const switchIssues = dialectChangeIssues(
        dialectActions.switchReport,
        session.dialect,
        messages.dialectNames[session.dialect as Dialect] ?? session.dialect,
        (tableId) => entries.get(tableId)?.kind === "table",
      );
      const listed = [
        ...session.issues.errors.map((issue) => ({ issue, severity: "error" as const })),
        ...session.issues.warnings.map((issue) => ({ issue, severity: "warning" as const })),
      ];
      const coreIssues = listed.map(({ issue, severity }, position): PanelIssue => {
        const table = issue.object_ids
          .map((objectId) => entries.get(objectId))
          .find((entry) => entry?.kind === "table");
        return {
          id: `${issue.code}-${position}`,
          severity,
          message: issue.message,
          tableId: table?.id,
          tableName: table && shownNameOf(table),
          // Built when the panel draws the row (it draws only the rows in view, PF-01.3), so a
          // diagram with thousands of issues never reads their tables' details here (EX-12.5).
          get fix() {
            return isSchemaEditable() ? issueFix(issue, issueFixContext) : undefined;
          },
        };
      });
      return orderPanelIssues(
        switchIssues,
        coreIssues,
        index.tables.map((table) => table.id),
      );
    },
  );
  const issues = $derived(heldIssues.current);

  // The core's events keep the light index, the render cache, the panels and the selection current.
  const stopListening = session.onChange((change) => {
    if (isServerMode) {
      liveSaving?.noteChange(change);
    }
    if (discussionsInEditor) {
      discussions?.noteDeleted(change.removed.flatMap((id) => index.get(id) ?? []));
    }
    index.applyChange(change);
    renderCache.applyChange(change);
    details.applyChange(change);
    namedEnums.applyChange(change);
    selection.forget(change.removed);
  });

  /** Counts documents whose light index has loaded; the canvas starts a fresh view on each. */
  let documentVersion = $state(0);
  $effect(() => {
    const openCount = session.openCount;
    if (openCount === 0) {
      return;
    }
    untrack(() => {
      details.clear();
      codePaneState.forgetPlace();
      dialectActions.switchReport = null;
      takeAccess();
      void namedEnums.load();
      // A live diagram that was loaded again keeps the selection that is still there (RT-01.8).
      const keptIds = isServerMode && controller.isLive ? selection.selectedIds : [];
      selection.clear();
      // A diagram with Table comments collapsed opens with comments hidden (DM-05.5).
      layout.showCommentsAsDiagramSays(session.areCommentsCollapsed);
      // The core sizes tables with comments shown or not (CO-12.3) before the index loads.
      void session
        .setCommentsShown(layout.areCommentsShown)
        .catch(() => {})
        .then(async () => {
          const entriesBefore = index.entries;
          await index.load(session);
          if (discussionsInEditor) {
            // What went while the diagram was not followed, as during a long absence.
            const isGone = ({ id }: IndexEntry) => index.get(id) === undefined;
            discussions?.noteDeleted([...entriesBefore.values()].filter(isGone));
          }
        })
        .then(() => {
          documentVersion = openCount;
          const idsStillThere = keptIds.filter((id) => index.get(id));
          if (idsStillThere.length > 0 && selection.selectedIds.length === 0) {
            selection.selectMany(idsStillThere);
          }
        });
    });
  });

  /** Shows or hides comments on the canvas (CO-12.3): the core resizes tables, then they redraw. */
  async function setCommentsShown(isShown: boolean): Promise<void> {
    layout.setCommentsShown(isShown);
    await redrawWithComments();
  }

  /** The core resizes tables for the layout's Show comments, then the index and canvas redraw. */
  async function redrawWithComments(): Promise<void> {
    await session.setCommentsShown(layout.areCommentsShown).catch(() => {});
    await index.load(session);
    renderCache.requestRefresh();
  }

  // Table comments collapsed changed by Diagram settings, undo or redo applies at once (DM-05.5).
  // The open effect handles each opening, so the first value after an opening is only noted.
  let lastSeenOpenCount = 0;
  let lastSeenCommentsCollapsed = false;
  $effect(() => {
    const areCommentsCollapsed = session.areCommentsCollapsed;
    const openCount = session.openCount;
    if (openCount === 0) {
      return;
    }
    if (openCount !== lastSeenOpenCount) {
      lastSeenOpenCount = openCount;
      lastSeenCommentsCollapsed = areCommentsCollapsed;
      return;
    }
    if (areCommentsCollapsed === lastSeenCommentsCollapsed) {
      return;
    }
    lastSeenCommentsCollapsed = areCommentsCollapsed;
    untrack(() => {
      layout.showCommentsAsDiagramSays(areCommentsCollapsed);
      void redrawWithComments();
    });
  });

  $effect(() => {
    canvas.isEditable = isEditable();
    canvas.schemaPauseReason = schemaPause();
  });

  // The open diagram's dialect, and after a switch (DB-14.1), its undo or redo, the new one's
  // types for the picker.
  $effect(() => {
    const dialect = session.dialect;
    if (dialect && session.openCount > 0) {
      untrack(() => void catalog.load(session, dialect));
    }
  });

  // Each table's issue count for the badge in its header, as the design preview shows (CV-23.1).
  $effect(() => {
    const counts: Record<string, number> = {};
    for (const issue of issues) {
      if (issue.tableId) {
        counts[issue.tableId] = (counts[issue.tableId] ?? 0) + 1;
      }
    }
    canvas.issueCountByTable = counts;
  });

  // Several selected tables show the Inspector, which lists them, as the design preview does
  // (SE-06.2), when the left panel is open. The switch comes in a task of its own after the one
  // that selected them: hiding the Tables list takes the browser time in proportion to the whole
  // list, so the canvas answers the lasso first and neither task runs long (PF-01.5). A newer
  // selection before then cancels it.
  $effect(() => {
    const selectedIds = selection.selectedIds;
    const tableCount = untrack(
      () => selectedIds.filter((id) => index.get(id)?.kind === "table").length,
    );
    if (tableCount <= 1) {
      return;
    }
    const switchTimer = setTimeout(() => {
      if (layout.isLeftPanelOpen) {
        layout.setLeftPanelTab("inspector");
      }
    }, 0);
    return () => clearTimeout(switchTimer);
  });

  // The docs read the open diagram, with its unsaved changes, for as long as it is open here.
  $effect(() => {
    host.openDiagram =
      controller.status === "ready"
        ? {
            diagramId,
            get documentVersion() {
              return `${session.openCount}.${session.revision}`;
            },
            // Code that is still on its way changes the version once it is there.
            readDocument: () => readOpenDiagram({ waitsForCode: false }),
          }
        : null;
  });

  followShowOnCanvas({
    isReady: () => controller.status === "ready" && documentVersion > 0 && !host.isBehindDocs,
    show: ({ tableId, columnId }) => {
      if (index.get(tableId)?.kind !== "table") {
        return;
      }
      void withCanvasShown(layout, () => {
        locateTable(tableId);
        if (columnId !== null) {
          canvas.callbacks.editColumn(tableId, columnId);
        }
      });
    },
  });

  // The link to a discussion (DS-02.5) or a canvas thread (DS-12.6). An id of none opens the panel too, which says so.
  if (discussionsInEditor && discussions) {
    followAskedAddress({
      isReady: () => controller.status === "ready" && discussions.isOffered && !host.isBehindDocs,
      take: discussionsInEditor.takeAsked,
      show: (threadId) => void discussions.showLinked(threadId),
    });
  }

  // The link to a proposal (PR-02.3). An id of none opens the panel too, which says so.
  if (proposalsInEditor && proposals) {
    followAskedAddress({
      isReady: () => controller.status === "ready" && proposals.isOffered && !host.isBehindDocs,
      take: proposalsInEditor.takeAsked,
      show: (askedText) => proposals.showProposal(askedText),
    });
  }

  // The browser's Back can lead to the docs with a dialog open here, which would stay over them.
  $effect(() => {
    if (host.isBehindDocs) {
      untrack(closeDialogs);
    }
  });

  function closeDialogs() {
    isSettingsOpen = false;
    isPreferencesOpen = false;
    isShortcutsSheetOpen = false;
    isAboutDialogOpen = false;
    isCommandPaletteOpen = false;
    isSavedDiagramsDialogOpen = false;
    isMakeCopyOpen = false;
    pendingOpen = null;
    versionDialog = null;
    takeToAi.close();
    layout.closeExport();
    layout.closeSaveAs();
    if (layout.isImportDialogOpen) {
      void importFlow.close();
      layout.closeImport();
    }
  }

  let now = $state(new Date());
  /** The top bar's save status (PG-11.3), in the design preview's words. */
  const savedState = $derived(describeSaveStatus(controller.saveStatus, now));
  /** The linked file, or another tab, has changes that the next Save merges (PG-19.6, PG-19.7). */
  const isChangedElsewhere = $derived(
    ["changed_elsewhere", "changed_in_other_tab"].includes(controller.saveStatus.kind),
  );

  /**
   * The file this page opens: handed over in this window, or sent by the tab that opened this one
   * in a new window (PG-09.10). A tab reloaded after the transfer finds nobody answering and opens
   * the browser copy or the draft.
   */
  async function openedFile(): Promise<LinkedDiagramFile | null> {
    const transferId = page.url.searchParams.get(transferSearchParameter);
    if (!transferId) {
      return handOff.take(diagramId);
    }
    const file = await receiveTransferredFile(transferId);
    const address = new URL(page.url.href);
    address.searchParams.delete(transferSearchParameter);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(address, page.state);
    return file;
  }

  /** A diagram that this tab left untouched and never saved opens as it was (PG-08.12). */
  async function openUntouchedAgain(): Promise<boolean> {
    const untouched = isKeptNowhere ? null : readUntouchedDiagram(diagramId, place);
    return untouched !== null && (await controller.openUntouched(diagramId, untouched));
  }

  /**
   * The page is left: this tab's session remembers the diagram while it is untouched (PG-08.12). One
   * that moves to an account is not wanted here any more.
   */
  function rememberUntouched() {
    if (isKeptNowhere || controller.status !== "ready") {
      return;
    }
    const untouched = accountMove === null ? controller.untouchedDocument : null;
    if (untouched === null) {
      forgetUntouchedDiagram(diagramId, place);
    } else {
      keepUntouchedDiagram(diagramId, untouched, place);
    }
  }

  /** The reading of the link this diagram was opened from, while its log is shown (PG-04.1). */
  let openedLinkReading = $state.raw<ImportReading | null>(null);
  /** The log's title when no link brought the reading. */
  let openedLogTitle = $state<string | undefined>();
  /** The log's dialog is loaded when a link has one, and then stays on the page. */
  let isOpenedLinkLogNeeded = $state(false);

  /** Says once what a link brought: its log when there is one, else the counts (PG-04.1). */
  function reportLinkReading(reading: ImportReading, logTitle?: string) {
    if (reading.warnings.length + reading.skipped.length > 0) {
      openedLinkReading = reading;
      openedLogTitle = logTitle;
      isOpenedLinkLogNeeded = true;
      return;
    }
    const labels = editorMessages.importDialog;
    toast.success(labels.imported(reading.stats.tables), {
      description: labels.counts(reading.stats),
    });
  }

  onMount(() => {
    const clock = setInterval(() => (now = new Date()), 30_000);
    const opening = openedFile();
    // Work that was never saved, chosen on the start page (PG-08.11).
    const isRecoverRequested = !isOnServer && page.url.searchParams.has(recoverSearchParameter);
    // Server mode's Import SQL start (DM-07.3): taken now, so it opens once, never after a reload.
    const pendingImport = pendingImports.take(diagramId);
    // Back from signing in for Save to account (PG-03.1); the tab's mark counts once.
    const isMoveRequested = canSaveToAccount && takeMoveRequest(diagramId, new URL(page.url.href));
    void session
      .start(appVersion)
      .then(() => opening)
      .then(async (file) => {
        if (file) {
          await controller.openFile(file, { isLinkDraft: file.openedLink !== undefined });
        } else if (
          !(isRecoverRequested && (await controller.openNeverSaved(diagramId)) === "opened") &&
          !(await openUntouchedAgain())
        ) {
          await controller.openSaved(diagramId);
        }
        if (isMoveRequested) {
          // The changes the editor kept before it left for signing in.
          await controller.restoreRecoveryDraft();
        }
        return file?.openedLink ?? null;
      })
      .then(async (openedLink) => {
        const requested = takeRequestedVersionIds();
        if (controller.status === "ready") {
          // The tab lock and a requested restore read the level right away.
          takeAccess();
          await startTabLock();
          if (tabLock.isEditingHere) {
            // A file just opened has nothing newer on disk, so this speaks for the list's copy.
            void controller.tellWhenFileChanged();
          }
          if (pendingImport) {
            openPendingImport(pendingImport);
          }
          if (openedLink?.reading) {
            reportLinkReading(openedLink.reading, openedLink.logTitle);
          }
          if (isMoveRequested) {
            void saveToAccount({ isBackFromSigningIn: true });
          }
        }
        // Not before the tab lock has said whether another tab edits the diagram.
        const reason = levelReason();
        if (requested.toRestore !== null && reason !== null && controller.status === "ready") {
          toast.error(peopleMessages.versionNotRestored, { description: reason });
        } else if (requested.toRestore !== null && session.isDiagramLocked) {
          toast.error(editorMessages.diagramLock.diagramIsLocked);
        } else {
          versionIdToRestore = requested.toRestore;
        }
        // A diagram from a link is new and has no versions: its log or Import dialog opens alone.
        const canCompare = controller.status === "ready" && openedLink === null;
        if (requested.toCompare !== null && canCompare) {
          void compareWithCurrent(requested.toCompare);
        } else {
          isCompareRequested = false;
        }
      });
    return () => clearInterval(clock);
  });

  // The Tables list search runs again when its text or the diagram changes (NV-07).
  $effect(() => {
    void tableSearch.text;
    void index.entries;
    // A column's new name leaves the index as it is.
    void session.revision;
    untrack(() => tableSearch.refresh());
  });

  onDestroy(() => {
    rememberUntouched();
    isEditorClosed = true;
    thumbnailUploader?.stop();
    versionHistory?.close();
    memoryMonitor.stop();
    tableSearch.stop();
    stopListening();
    tabLock.close();
    controller.stopAutosave();
    controller.closeLive();
    presence?.close();
    dismissFileChangedNotice();
    dismissMergedNotice();
    session.close();
  });

  // A recovery draft shortly after every change (PG-08.3), while this tab edits the diagram.
  $effect(() => {
    if (session.isDirty && tabLock.isEditingHere) {
      // Reading the revision makes every change run this again, and code with errors, which leaves the
      // diagram as it is, does by being typed and read.
      void session.revision;
      void session.codeWriter?.isAhead;
      controller.noteChange();
      forgetUnchangedTemplateDiagram(diagramId, place, rememberedValues);
    }
  });

  // A tab that lost editing writes nothing by itself any more (PG-17.4): what it has not saved stays in it
  // and in its draft, and is merged when it takes editing back.
  $effect(() => {
    if (!isOnServer && !tabLock.isEditingHere) {
      untrack(() => controller.stopAutosave());
    }
  });

  // Turning Autosave off drops a waiting autosave; the changes wait for Save (PG-17.2).
  $effect(() => {
    if (!isOnServer && !savingPreferences.isAutosaveOn) {
      untrack(() => controller.stopAutosave());
    }
  });

  // Server mode: autosave follows the diagram's setting at once, from Diagram settings or undo
  // (DM-05.6). Reading it here makes every change run this again.
  $effect(() => {
    void session.autosaveSeconds;
    untrack(() => controller.followAutosaveSetting());
  });

  /** A hidden tab may be closed or frozen: write the draft, and save to the server (SV-06.9). */
  function flushDraftWhenHidden() {
    if (document.visibilityState === "hidden") {
      void controller.flushDraft();
      void controller.saveWhenHidden();
      rememberUntouched();
    }
  }

  async function restoreRecoveredChanges() {
    const restored = await controller.restoreRecoveryDraft();
    if (isServerMode && restored === "sent") {
      if (liveSaving?.keptCode) {
        // The code says it itself, once it has its place.
        return;
      }
      if (!session.isDiagramLocked) {
        // A locked diagram takes none of them, which the list of refused changes says.
        toast(liveMessages.keptSent);
      }
      return;
    }
    if (controller.status === "ready") {
      toast(messages.recovery.restored);
      await startTabLock();
    }
  }

  /** Only a tab that can change the diagram takes the editing (PG-08.6, TM-03.4). */
  async function startTabLock() {
    if (isChangeAllowed()) {
      await tabLock.start();
    }
  }

  /**
   * "Edit here" (PG-08.6): take editing over, then reload what the other tab saved. Changes of this tab
   * that were not saved stay, and its next Save merges them with what the other tab saved (PG-19.6).
   */
  async function editHere() {
    isTakingOverEditing = true;
    try {
      await tabLock.takeOver();
      // Never saved, and nothing of its own here: the draft may have more, from the tab that had it.
      const isOnlyInDraft =
        !isOnServer && controller.saveStatus.kind === "never_saved" && !session.isDirty;
      const reopened = isOnlyInDraft ? await controller.openNeverSaved(diagramId) : "none";
      if (reopened === "saved") {
        await controller.openSaved(diagramId);
      } else if (reopened === "none" && !isOnServer && controller.hasUnsavedChanges) {
        await controller.keepEditing();
      } else if (reopened === "none" && controller.savedAt) {
        await controller.openSaved(diagramId);
        void controller.tellWhenFileChanged();
      }
    } finally {
      isTakingOverEditing = false;
    }
    toast(messages.tabLock.editingHere);
  }

  // Leaving with unsaved changes (PG-08.4): the browser asks when the tab closes or reloads;
  // moving to another page of the app, such as the list through File > Close or the logo
  // (PG-08.7), opens our own dialog. Leaving destroys this component, which closes the session.
  // In server mode with autosave on (DM-03.6) leaving inside the app saves first and asks nothing,
  // unless that save fails; with autosave off it asks as static mode does.
  let pendingLeaveUrl = $state<URL | null>(null);
  let isLeaveConfirmed = false;
  let isSavingToLeave = $state(false);
  /** Server mode: the save before leaving runs; another way back waits for it. */
  let isSavingBeforeLeaving = false;
  /** What goes on once text that was not sent in Discussions is given up; null without the question. */
  let afterUnsentText = $state.raw<(() => void) | null>(null);
  let isUnsentTextGivenUp = false;

  /** Asks first when text that was typed in Discussions would be lost. */
  function withoutUnsentText(goOn: () => void) {
    if (discussions?.hasUnsentText) {
      afterUnsentText = goOn;
    } else {
      goOn();
    }
  }

  function giveUpUnsentText() {
    const goOn = afterUnsentText;
    afterUnsentText = null;
    goOn?.();
  }

  function stayInEditor() {
    pendingLeaveUrl = null;
    isUnsentTextGivenUp = false;
  }

  beforeNavigate((navigation) => {
    if (isKeptNowhere) {
      return;
    }
    // The editor stays open behind the diagram's docs, so nothing is left (DC-01.3).
    if (!navigation.willUnload && host.keepsEditorOnWayTo(navigation.to)) {
      return;
    }
    // Text in Discussions is no change of the diagram: no save keeps it, so it is asked about first.
    if (discussionsInEditor && discussions?.hasUnsentText && !isUnsentTextGivenUp) {
      navigation.cancel();
      if (!navigation.willUnload && navigation.to) {
        const { url } = navigation.to;
        const wasLeaveConfirmed = isLeaveConfirmed;
        isLeaveConfirmed = false;
        withoutUnsentText(() => {
          isUnsentTextGivenUp = true;
          isLeaveConfirmed = wasLeaveConfirmed;
          // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
          void goto(url);
        });
      }
      return;
    }
    if (isLeaveConfirmed) {
      return;
    }
    const isInAppNavigation = !navigation.willUnload && navigation.to !== null;
    if (
      isInAppNavigation &&
      controller.savesBeforeLeaving &&
      (controller.hasUnsavedChanges || controller.isSaving || session.hasPendingEdits())
    ) {
      navigation.cancel();
      if (navigation.to) {
        void saveThenLeave(navigation.to.url);
      }
      return;
    }
    if (!controller.hasUnsavedChanges) {
      // DM-01.6: the last save's thumbnail is rendered before the session closes.
      if (isInAppNavigation && navigation.to && hasThumbnailWork()) {
        navigation.cancel();
        void finishThumbnailThenLeave(navigation.to.url);
      }
      return;
    }
    navigation.cancel();
    if (!navigation.willUnload && navigation.to) {
      pendingLeaveUrl = navigation.to.url;
    }
  });

  /**
   * Server mode with autosave on (DM-03.6): saves, then leaves to `url`. A failed save or a
   * conflict question waiting opens the leave dialog instead (Save, Don't save or Cancel).
   */
  async function saveThenLeave(url: URL) {
    if (isSavingBeforeLeaving) {
      return;
    }
    isSavingBeforeLeaving = true;
    try {
      if (await controller.saveBeforeLeaving()) {
        await finishThumbnail();
        isLeaveConfirmed = true;
        // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
        await goto(url);
      } else {
        pendingLeaveUrl = url;
      }
    } finally {
      isSavingBeforeLeaving = false;
    }
  }

  /** Nothing unsaved, but a thumbnail waits or renders (DM-01.6): finish it, then leave. */
  async function finishThumbnailThenLeave(url: URL) {
    if (isSavingBeforeLeaving) {
      return;
    }
    isSavingBeforeLeaving = true;
    try {
      await finishThumbnail();
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
      await goto(url);
    } finally {
      isSavingBeforeLeaving = false;
    }
  }

  /** Reload or Save as a copy after a refused save (SV-06.10, TM-03.5), one at a time. */
  let isAnsweringConflict = $state(false);

  async function answerConflict(answer: () => Promise<void>) {
    if (isAnsweringConflict) {
      return;
    }
    isAnsweringConflict = true;
    try {
      await answer();
    } finally {
      isAnsweringConflict = false;
    }
  }

  /** Save as a copy in the list of refused changes: those that a lock refused, in a new diagram (DM-12.6). */
  async function saveLockedOutAsCopy() {
    if (loadLockedOutChanges && liveSaving) {
      const { openLockedOut } = await loadLockedOutChanges();
      const ports = { openSession: session, startSession: startShortSession };
      await diagramCommands.saveChangesAsCopy(
        liveSaving.lockedOut.map((document) => () => openLockedOut(document, ports)),
      );
    }
  }

  /** Reload after an update of the server (RT-04.8), only once the browser has what waits. */
  async function reloadUpdatedApp() {
    if (await controller.keepForNextPage()) {
      isLeaveConfirmed = true;
      location.reload();
      return;
    }
    const labels = liveMessages.appUpdated;
    toast.error(labels.notKept, { description: labels.notKeptHint });
  }

  // Reload in the message about a new version (PG-18.4), which the installed app brings. Where nothing
  // outlasts the page a reload would take all of it, so the message waits for the next page.
  $effect(() => {
    openPage.isMessageHeld = layout.isPresenting || isKeptNowhere;
  });
  onMount(() => {
    openPage.prepareForReload = async () => {
      try {
        await controller.keepForReload({ isEditingHere: tabLock.isEditingHere });
      } catch {
        controller.resumeWriting();
        return false;
      }
      isLeaveConfirmed = true;
      return true;
    };
    return () => {
      openPage.prepareForReload = null;
      openPage.isMessageHeld = false;
    };
  });

  async function leave() {
    const url = pendingLeaveUrl;
    pendingLeaveUrl = null;
    if (url) {
      // The leave dialog's Save (with autosave off) saved just now: its thumbnail first (DM-01.6).
      await finishThumbnail();
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
      await goto(url);
    }
  }

  /** Don't save. Another tab that edits the diagram keeps its draft. */
  async function leaveWithoutSaving() {
    if (!isOnServer && tabLock.isEditingHere) {
      await controller.dropNeverSaved().catch(() => undefined);
    }
    await leave();
  }

  async function saveAndLeave() {
    // Save may ask about a changed file (PG-19.3), which this dialog would be in the way of.
    isSavingToLeave = true;
    try {
      await diagramCommands.save();
    } finally {
      isSavingToLeave = false;
    }
    if (!controller.hasUnsavedChanges) {
      await leave();
    } else {
      stayInEditor();
    }
  }

  /**
   * Opening another diagram with unsaved changes asks this window or a new window (PG-09.10), as
   * the design preview does; without unsaved changes it opens here at once.
   */
  type PendingOpen = { openHere: () => Promise<unknown>; openInNewWindow: () => void };
  let pendingOpen = $state<PendingOpen | null>(null);

  async function whenSaved(openHere: PendingOpen["openHere"], openInNewWindow: () => void) {
    if (controller.isLive && controller.hasUnsavedChanges) {
      // On its way already, so there is nothing to ask (RT-07.1).
      await controller.saveBeforeLeaving();
    }
    if (!controller.hasUnsavedChanges) {
      void openHere();
      return;
    }
    pendingOpen = { openHere, openInNewWindow };
  }

  /**
   * Opening here after the question: the leave guard does not ask again. A file window closed
   * without a file leaves the diagram here, and leaving later asks again.
   */
  async function openHereAfterAnswer(open: PendingOpen | null) {
    if (!open) {
      return;
    }
    isLeaveConfirmed = true;
    try {
      await open.openHere();
    } finally {
      isLeaveConfirmed = false;
    }
  }

  async function saveAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    await diagramCommands.save();
    if (!controller.hasUnsavedChanges) {
      await openHereAfterAnswer(open);
    }
  }

  function discardAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    const isDraftUnwanted =
      !isOnServer && tabLock.isEditingHere && controller.saveStatus.kind === "never_saved";
    void openHereAfterAnswer(open).then(() => {
      // Not when the file window was closed without a file, which leaves the diagram here (PG-08.11).
      if (isDraftUnwanted && isEditorClosed) {
        return storage.recoveryDrafts.remove(diagramId).catch(() => undefined);
      }
    });
  }

  function openInNewWindow() {
    const open = pendingOpen;
    pendingOpen = null;
    open?.openInNewWindow();
  }

  /**
   * File > Open > This device... (Mod+O): the file picker opens in a click, the menu's without
   * unsaved changes, otherwise the question's button.
   */
  function openFromDevice() {
    void whenSaved(
      () => diagramCommands.open(),
      () => void diagramCommands.open({ where: "new_window" }),
    );
  }

  /** File > Open > Browser... (D7): the diagrams saved in this browser, with their linked files. */
  let isSavedDiagramsDialogOpen = $state(false);
  let savedDiagrams = $state<SavedDiagramChoice[]>([]);

  /** The saved diagrams beside this one: on a server those of its place, Personal or a team (DM-06). */
  async function listDiagramsHere(): Promise<DiagramSummary[]> {
    if (serverStorage === null || loadAccountPlaces === undefined) {
      return storage.diagrams.list();
    }
    const { listPlaceOfDiagram } = await loadAccountPlaces();
    return listPlaceOfDiagram(serverStorage, diagramId);
  }

  /** The diagrams saved in this browser, each with its linked folder and file name. */
  async function savedDiagramChoices(): Promise<SavedDiagramChoice[]> {
    const [summaries, links] = await Promise.all([
      listDiagramsHere(),
      storage.fileLinks.list().catch(() => []),
    ]);
    const linkedFileNames = new Map(
      links.map((link) => [
        link.diagramId,
        linkedFilePath({ folderName: link.folderHandle?.name ?? null, fileName: link.fileName }),
      ]),
    );
    return summaries.map((summary) => ({
      ...summary,
      linkedFileName: linkedFileNames.get(summary.id) ?? null,
    }));
  }

  async function openFromBrowser() {
    try {
      savedDiagrams = await savedDiagramChoices();
      isSavedDiagramsDialogOpen = true;
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  /** File > Switch diagram and the palette's Diagrams (NV-08); leaving asks in `beforeNavigate`. */
  const diagramSwitch: DiagramSwitch | undefined = isKeptNowhere
    ? undefined
    : {
        readOthers: async () => otherDiagrams(await listDiagramsHere(), diagramId, new Date()),
        // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
        open: (otherDiagramId) => void goto(place.diagramPath(otherDiagramId)),
        // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
        openList: () => void goto(place.listPath),
      };

  /** File > Make a copy (DM-04.1, DM-04.2): a new diagram or another saved one. */
  let isMakeCopyOpen = $state(false);
  let copyTargets = $state<SavedDiagramChoice[]>([]);
  /** Where a copy on a server can go (DM-06.3). */
  let accountPlaces = $state.raw<AccountPlaceChoices>();

  async function openMakeCopy() {
    // A list that cannot be read still offers a new diagram, and without teams it goes to Personal.
    const [diagramsHere, places] = await Promise.all([
      savedDiagramChoices().catch(() => []),
      readAccountPlaces().catch(() => undefined),
    ]);
    // Only a diagram the person may change can take the copy (TM-03.6).
    copyTargets = diagramsHere.filter((diagram) => diagram.isChangeAllowed !== false);
    accountPlaces = places;
    isMakeCopyOpen = true;
  }

  async function readAccountPlaces(): Promise<AccountPlaceChoices | undefined> {
    if (serverStorage === null || loadAccountPlaces === undefined) {
      return undefined;
    }
    return (await loadAccountPlaces()).readAccountPlaceChoices();
  }

  function openSavedDiagram(savedDiagramId: string) {
    isSavedDiagramsDialogOpen = false;
    const diagramPath = place.diagramPath(savedDiagramId);
    void whenSaved(
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      () => goto(diagramPath),
      () => void window.open(diagramPath, "_blank"),
    );
  }

  /**
   * A file dropped on the open editor goes to the import dialog, read at once (IM-01.2, D15); with
   * Shift held it opens in a new tab (PG-09.10).
   */
  function importDroppedFile(file: OpenedFile | null, { isShiftHeld }: { isShiftHeld: boolean }) {
    if (!file || layout.isPresenting) {
      return;
    }
    if (isShiftHeld && !isKeptNowhere) {
      void openFileInEditor(file, {
        handOff,
        startSession: startShortSession,
        place,
        where: "new_window",
      });
      return;
    }
    if (mayImport()) {
      layout.openImport();
      void importFlow.readFileBytes(file.name, file.bytes);
    }
  }

  /** Whether something can be imported now; a toast says why not. */
  function mayImport(): boolean {
    if (!isEditable()) {
      const reason = isSavingKept() ? lockReason() : null;
      toast.error(reason ?? editorMessages.importDialog.readOnlyDiagram);
      return false;
    }
    const pauseReason = schemaPause();
    if (pauseReason !== null) {
      toast(pauseReason);
      return false;
    }
    return true;
  }

  /**
   * Opens the Import dialog the launchpad asked for (DM-07.3), with the dropped SQL file read into
   * it (DM-07.5), or on a link's GitHub repository to pick a file from (PG-04.2), once the diagram
   * is open and editable here.
   */
  function openPendingImport(pendingImport: PendingImport) {
    if (!isEditable()) {
      return;
    }
    layout.openImport();
    if (pendingImport.file) {
      void importFlow.readFileBytes(pendingImport.file.name, pendingImport.file.bytes);
    } else if (pendingImport.githubAddress !== undefined) {
      void importFlow.openGithubAddress(pendingImport.githubAddress);
    }
  }

  /** Brings a table into view and selects it (the Issues panel's "Show on canvas"). */
  function locateTable(tableId: string) {
    selection.select(tableId);
    const entry = index.get(tableId);
    if (entry) {
      viewport.centerOn(entry);
    }
  }

  /**
   * Show on canvas in a discussion (DS-02.4), as in the design preview: a table or a group comes to the
   * middle at the zoom there is, and a note fills the view.
   */
  function showDiscussedObject(anchor: DiscussionAnchor) {
    void withCanvasShown(layout, () => {
      if (anchor.kind === "table") {
        locateTable(anchor.id);
      } else if (anchor.kind === "group") {
        selection.select(anchor.id);
        const region = index.groupRegionOf(anchor.id);
        if (region) {
          viewport.centerOn(region);
        }
      } else if (anchor.kind === "note") {
        selection.select(anchor.id);
        commands.run("view.zoomToSelection");
      }
    });
  }

  /** Whether something on this canvas has a badge now (DS-03.1); never while presenting (DS-08.3). */
  const hasDiscussionBadges = $derived(
    discussions !== null &&
      (discussions.discussedObjects.length > 0 || (assistant?.findingCounts.size ?? 0) > 0) &&
      !layout.isPresenting &&
      !isEditorCovered &&
      !host.isBehindDocs,
  );

  const areThreadsSeen = $derived(!layout.isPresenting && !isEditorCovered && !host.isBehindDocs);
  /** Whether a canvas thread has a pin on this canvas (DS-12.1). */
  const hasThreadPins = $derived(
    areThreadsSeen && discussions !== null && discussions.pinnedThreads.length > 0,
  );
  /** Whether a canvas thread is being put (DS-11.1). */
  const isPuttingThread = $derived(areThreadsSeen && (discussions?.threadTool.isInUse ?? false));
  /** Whether a thread is open beside its pin (DS-12.1). */
  const isPinOpen = $derived(areThreadsSeen && (discussions?.openCanvasThread.isOpen ?? false));
  /** The colors of the people who are here, which their pins have too. */
  const nobodysColors: ReadonlyMap<string, number> = new Map();
  const colorsHere = $derived(presence?.others.colorNumbers ?? nobodysColors);

  /** The panel while an object is chosen for one of its discussions (DS-05.3), else null. */
  const choosingDiscussions = $derived(
    layout.isPresenting || isEditorCovered || host.isBehindDocs
      ? null
      : (discussions?.choosing ?? null),
  );

  /** The table drawn there as a rectangle, zoomed far out on a large diagram. */
  const tableAtPoint = (clientX: number, clientY: number) =>
    canvas.rectangleTableAt({ clientX, clientY });

  /** The view commands whose keys still work while presenting (CV-20.2). */
  const presentingCommandIds = ["view.zoomIn", "view.zoomOut", "view.fitToView"] as const;

  /**
   * While presenting the diagram is read-only, as in the design preview: Escape stops,
   * Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawings, the zoom and fit keys still work,
   * and every other editor shortcut does nothing (Ctrl/Cmd+C and Ctrl/Cmd+F keep the browser's).
   */
  function handlePresentationShortcut(event: KeyboardEvent) {
    const hasModifier = event.metaKey || event.ctrlKey;
    if (event.key === "Escape") {
      event.preventDefault();
      presence?.stopFollowing();
      layout.stopPresenting();
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        layout.presentation.redo();
      } else {
        layout.presentation.undo();
      }
      return;
    }
    for (const commandId of presentingCommandIds) {
      const command = commands.find(commandId);
      const shortcuts = [command?.shortcut, ...(command?.extraShortcuts ?? [])];
      if (shortcuts.some((shortcut) => shortcut && matchesShortcut(event, shortcut))) {
        event.preventDefault();
        commands.run(commandId);
        return;
      }
    }
    if (hasModifier && !["c", "f"].includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
  }

  // Editor shortcuts come from the CommandRegistry (02-feature-inventory.md section 11). Delete
  // and Backspace on a focused button in a panel do not delete the selected table. While
  // presenting, only the presentation keys work (CV-20.1, CV-20.2), as in the design preview.
  function handleShortcut(event: KeyboardEvent) {
    // Compare mode, a review and the docs have their own keys, and nothing behind them changes
    // (VH-05.4, PR-03.6).
    if (isEditorCovered || host.isBehindDocs || isUsedByCodeEditor(event)) {
      return;
    }
    if (layout.isPresenting) {
      handlePresentationShortcut(event);
      return;
    }
    // Ctrl/Cmd+K opens the command palette (NV-03.1), also while typing, as in the preview.
    const hasModifier = event.metaKey || event.ctrlKey;
    if (
      hasModifier &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k" &&
      !isKeyOfMenuOrDialog(event)
    ) {
      event.preventDefault();
      isCommandPaletteOpen = true;
      return;
    }
    const isDeleteKey = event.key === "Delete" || event.key === "Backspace";
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (
      isDeleteKey &&
      target?.closest("button, [role=button]") &&
      !target.closest(".svelte-flow")
    ) {
      return;
    }
    commands.runShortcut(event);
  }

  // Ctrl/Cmd+V on the canvas (SE-03.3): the browser's paste event carries the clipboard's text
  // without asking for permission. Our own copy pastes exactly; fields keep their own paste.
  function handlePaste(event: ClipboardEvent) {
    if (
      isEditorCovered ||
      host.isBehindDocs ||
      isTyping(event.target) ||
      isInMenuOrDialog(event.target) ||
      !isEditable()
    ) {
      return;
    }
    event.preventDefault();
    void clipboard.pasteText(event.clipboardData?.getData("text/plain") ?? "");
  }
</script>

<svelte:head>
  {#if !host.isBehindDocs}
    <title>{diagramName} | {messages.appName}</title>
  {/if}
</svelte:head>

<svelte:window
  onkeydown={handleShortcut}
  onpaste={handlePaste}
  onpagehide={() => {
    void controller.flushDraft();
    rememberUntouched();
  }}
/>
<svelte:document onvisibilitychange={flushDraftWhenHidden} />

<FileDropTarget
  onFile={importDroppedFile}
  dropMessage={editorMessages.importDialog.dropToImport}
  isIgnored={isEditorCovered || host.isBehindDocs}
/>

<!-- Before the editor on the page, so what looks for the canvas finds this one first. -->
{#if comparedVersion}
  <comparedVersion.CompareMode
    class="fixed inset-0 z-50"
    versions={versionsToCompare}
    startSides={{
      base: { kind: "version", versionId: comparedVersion.summary.id },
      other: { kind: "current" },
    }}
    readSide={comparedVersion.readSide}
    onCurrentCompared={(isCompared) => (isCurrentCompared = isCompared)}
    onExit={() => void exitCompare()}
  />
{/if}

{#snippet proposalReviewHead()}
  {#if proposals?.opened}
    {@const { ProposalReviewHead, proposals: panelState, userId } = proposals.opened}
    <ProposalReviewHead proposals={panelState} reader={{ userId, level: proposals.level }} />
  {/if}
{/snippet}

{#if changeReview.screen}
  <changeReview.screen.ChangeReview
    class="fixed inset-0 z-50"
    title={changeReview.screen.title}
    reviewed={changeReview.reviewed}
    unfitting={changeReview.unfitting}
    about={proposals?.isReviewing ? proposalReviewHead : undefined}
    isApplyOffered={changeReview.isApplyOffered}
    refusal={changeReview.refusal}
    notice={changeReview.notice}
    onApply={changeReview.apply}
    onClose={changeReview.close}
  />
{/if}

{#if controller.status !== "ready"}
  <!-- Two compared versions stay in front of it. -->
  <div class="contents" inert={comparedVersion !== null}>
    <EditorStatePage problem={openingProblem}>
      {#if controller.recoveryDraft}
        <p class="max-w-md text-sm" data-testid="recovery-offer">
          {messages.recovery.foundWithoutSave}
        </p>
        <div class="flex gap-2">
          <Button onclick={restoreRecoveredChanges}>{messages.recovery.restore}</Button>
          <Button variant="outline" onclick={() => controller.discardRecoveryDraft()}>
            {messages.recovery.discard}
          </Button>
        </div>
      {/if}
    </EditorStatePage>
  </div>
{:else}
  <!-- Svelte Flow sets its nodes visible itself, so only `inert` keeps them out of reach. -->
  <div
    class="flex h-dvh flex-col overflow-hidden {isEditorCovered ? 'invisible' : ''}"
    inert={isEditorCovered}
  >
    {#if !layout.isPresenting}
      <EditorTopBar
        {diagramName}
        {savedState}
        saveStatusKind={controller.saveStatus.kind}
        linkedFile={controller.linkedFile}
        saveStatusTip={isChangedElsewhere
          ? messages.saveStatus.clickToMerge
          : !isOnServer && controller.saveStatus.kind === "never_saved"
            ? messages.saveStatus.clickToChoosePlace
            : undefined}
        saveStatusHint={controller.isWaitingForFilePermission && !isChangedElsewhere
          ? messages.saveStatus.clickToAllowFile
          : undefined}
        saveProblem={controller.saveStatus.kind === "not_saved"
          ? (levelReason() ?? controller.saveStatus.reason)
          : undefined}
        onSaveStatusClick={isChangeAllowed() ? () => void diagramCommands.save() : undefined}
        documentLock={{
          isDiagramLocked: session.isDiagramLocked,
          onUnlock: diagramCommands.canKeep()
            ? () => diagramCommands.setDiagramLocked(false)
            : undefined,
          isTabReadOnly: isTabReadOnly && isChangeAllowed(),
          onEndReadOnly: () => setTabReadOnly(false),
        }}
        {diagramSwitch}
      >
        {#snippet afterName()}
          {#if access && loadShareControls}
            {#await loadShareControls() then { LevelBadge, PublicBadge }}<PublicBadge
                {access}
              /><LevelBadge {access} />{/await}
          {/if}
        {/snippet}
        {#snippet peopleHere()}
          {#if presence && presence.others.people.length > 0 && loadPresenceViews}
            {@const { others, following, follow, stopFollowing, whyNotShown, whyNotFollowed } =
              presence}
            {#await loadPresenceViews() then { PeopleAvatars }}
              <PeopleAvatars
                people={others.people}
                {whyNotShown}
                onFollow={follow}
                onStopFollowing={stopFollowing}
                followedUserId={following.followed?.userId}
                {whyNotFollowed}
                followers={others.followers}
              />
            {/await}
          {/if}
        {/snippet}
        {#snippet afterViewSwitch()}
          {#if !isKeptNowhere}
            <DocsLinkButton {docsAddress} />
          {/if}
          {#if canSaveToAccount}
            <SaveToAccountButton
              isBusy={accountMove !== null}
              isDisabled={!diagramCommands.canKeep()}
              onclick={() => void saveToAccount()}
            />
          {/if}
          <button
            type="button"
            class="hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none md:flex lg:mr-1"
            title={editorMessages.presentation.presentHint}
            onclick={() => commands.run("view.present")}
          >
            <PresentationIcon aria-hidden="true" class="size-3.5" /><span class="max-lg:sr-only"
              >{editorMessages.presentation.present}</span
            >
          </button>
          {#if access && loadShareControls}
            {#await loadShareControls() then { ShareMenu }}<ShareMenu
                {access}
                {diagramId}
                {diagramName}
              />{/await}
          {/if}
          {#if place.kind === "browser" && session.documentId !== null}
            {#await loadSnapshotShare() then SnapshotShare}<SnapshotShare
                bind:this={snapshotShare}
                readDocument={() => session.serialize({ markSaved: false })}
                saveToFile={openSaveToFile}
                loadLinkMaker={isKeptNowhere ? loadDiagramLinkMaker : undefined}
              />{/await}
          {/if}
        {/snippet}
      </EditorTopBar>
    {/if}

    {#if controller.recoveryDraft && !layout.isPresenting}
      <aside
        aria-label={messages.recovery.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="recovery-offer"
      >
        <span>
          {messages.recovery.found(describeSavedTime(controller.recoveryDraft.writtenAt, now))}
        </span>
        <Button size="sm" onclick={restoreRecoveredChanges}>{messages.recovery.restore}</Button>
        <Button size="sm" variant="outline" onclick={() => controller.discardRecoveryDraft()}>
          {messages.recovery.discard}
        </Button>
      </aside>
    {/if}

    {#if readOnlyFileWarning !== null && !layout.isPresenting}
      <aside
        aria-label={messages.newerFile.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="newer-file-banner"
      >
        <span>{readOnlyFileWarning}</span>
      </aside>
    {/if}

    {#if !tabLock.isEditingHere && !layout.isPresenting}
      <aside
        aria-label={messages.tabLock.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="read-only-banner"
      >
        <span>{messages.tabLock.message}</span>
        <Button size="sm" onclick={editHere}>{messages.tabLock.editHere}</Button>
      </aside>
    {/if}

    {#if controller.endedAccess !== null && loadShareControls && !layout.isPresenting}
      {@const endedAccess = controller.endedAccess}
      {#await loadShareControls() then { AccessEndedBanner }}
        <AccessEndedBanner
          {endedAccess}
          hasUnsavedChanges={controller.hasUnsavedChanges}
          isBusy={isAnsweringConflict}
          onSaveAsCopy={() => void answerConflict(diagramCommands.saveChangesAsCopy)}
          onExport={() => layout.openExport()}
        />
      {/await}
    {/if}

    {#if liveSaving?.signedOut && loadSignedOutBanner && !layout.isPresenting}
      {@const signedOut = liveSaving.signedOut}
      {#await loadSignedOutBanner() then SignedOutBanner}
        <SignedOutBanner
          {signedOut}
          hasUnsavedChanges={controller.hasUnsavedChanges}
          isBusy={isAnsweringConflict}
          onReload={() =>
            withoutUnsentText(() => void answerConflict(diagramCommands.reloadStoredVersion))}
          onSaveAsCopy={() => void answerConflict(diagramCommands.saveChangesAsCopy)}
        />
      {/await}
    {/if}

    {#if liveSaving?.isAppUpdated && loadAppUpdatedBanner && !layout.isPresenting}
      {#await loadAppUpdatedBanner() then AppUpdatedBanner}
        <AppUpdatedBanner
          hasUnsavedChanges={controller.hasUnsavedChanges}
          isBusy={isAnsweringConflict}
          onReload={() => void answerConflict(reloadUpdatedApp)}
        />
      {/await}
    {/if}

    <div class="relative flex min-h-0 flex-1">
      {#if layout.isLeftPanelOpen && !layout.isPresenting}
        <LeftPanel>
          {#snippet tablesTab()}
            <TablesPanel isCovered={isEditorCovered} />
          {/snippet}
          {#snippet inspectorTab()}
            <InspectorPanel />
          {/snippet}
        </LeftPanel>
      {/if}

      <main class="flex min-w-0 flex-1">
        <CodeSplit {layout} editorSide={viewPreferences.codeEditorSide}>
          {#snippet codePane(divider: Snippet)}
            <CodePane
              {divider}
              editorSide={viewPreferences.codeEditorSide}
              code={codePaneState}
              jump={codeJump}
              actions={codeActions}
              follower={presence?.code}
              {documentVersion}
              isReadOnly={!isEditable()}
              isResting={host.isBehindDocs}
              onCollapse={() => layout.setView("canvas")}
            />
          {/snippet}
          {#snippet canvas()}
            {#snippet discussionBadges(canvasView: CanvasLayerView)}
              {#await discussionsInEditor?.loadBadges() then DiscussionBadges}
                {#if DiscussionBadges && discussions}
                  <DiscussionBadges
                    {discussions}
                    findingCounts={assistant?.findingCounts}
                    onOpenFindings={(tableId) => assistant?.showFindingOf(tableId)}
                    {canvasView}
                  />
                {/if}
              {/await}
            {/snippet}
            {#snippet threadPins(canvasView: CanvasLayerView)}
              {#await discussionsInEditor?.loadThreadPins() then ThreadPins}
                {#if ThreadPins && discussions}
                  <ThreadPins
                    {discussions}
                    {colorsHere}
                    {canvasView}
                    isOffline={liveSaving?.isOffline ?? false}
                  />
                {/if}
              {/await}
            {/snippet}
            {#snippet layerOverObjects(canvasView: CanvasLayerView)}
              {#if hasDiscussionBadges}
                {@render discussionBadges(canvasView)}
              {/if}
              {#if hasThreadPins}
                {@render threadPins(canvasView)}
              {/if}
            {/snippet}
            {#snippet newThread(canvasView: CanvasLayerView)}
              {#await discussionsInEditor?.loadNewThread() then NewThread}
                {#if NewThread && discussions}
                  <NewThread {discussions} {colorsHere} {canvasView} />
                {/if}
              {/await}
            {/snippet}
            {#snippet openThread(canvasView: CanvasLayerView)}
              {#await discussionsInEditor?.loadThreadBubble() then OpenThread}
                {#if OpenThread && discussions}
                  <OpenThread {discussions} {canvasView} />
                {/if}
              {/await}
            {/snippet}
            {#snippet bubbleOverCanvas(canvasView: CanvasLayerView)}
              {#if isPuttingThread}
                {@render newThread(canvasView)}
              {/if}
              {#if isPinOpen}
                {@render openThread(canvasView)}
              {/if}
            {/snippet}
            {#snippet choosingLine()}
              {#await choosingDiscussions?.loadChoosingLine() then ChoosingLine}
                {#if ChoosingLine && discussions && choosingDiscussions}
                  <!-- Another mode takes the input anew. -->
                  {#key discussions.choosingMode}
                    <ChoosingLine.default
                      attachMode={discussions.choosingMode ??
                        choosingDiscussions.discussions.attachMode}
                      words={discussions.pinMoves.isConnecting
                        ? choosingDiscussions.canvasThreadWords
                        : undefined}
                      pinMoves={discussions.pinMoves.isConnecting
                        ? discussions.pinMoves
                        : undefined}
                      findObject={(kind, objectId) => discussions.findObject(kind, objectId)}
                      mayWrite={discussions.level !== "view"}
                      isOffline={liveSaving?.isOffline ?? false}
                      {tableAtPoint}
                    />
                  {/key}
                {/if}
              {/await}
            {/snippet}
            {#snippet followingFrame()}
              {#if presence?.following.followed && loadPresenceViews}
                {@const { following, stopFollowing } = presence}
                {#await loadPresenceViews() then { FollowingFrame }}
                  {#if following.followed}
                    <FollowingFrame
                      name={following.followed.name}
                      colorNumber={following.followed.colorNumber}
                      whereTheyAre={following.whereTheyAre}
                      onStop={stopFollowing}
                      isBelowToolbar={!layout.isPresenting}
                    />
                  {/if}
                {/await}
              {/if}
            {/snippet}
            {#snippet followersInBar()}
              {#if presence && presence.others.followers.length > 0 && loadPresenceViews}
                {@const { others } = presence}
                {#await loadPresenceViews() then { FollowersCount }}
                  <FollowersCount followers={others.followers} side="top" />
                {/await}
              {/if}
            {/snippet}
            <DiagramCanvas
              {session}
              {index}
              {renderCache}
              {documentVersion}
              isOptimizedViewOn={viewPreferences.isOptimizedViewOn}
              isCovered={isEditorCovered}
              {presence}
              layerOverObjects={hasDiscussionBadges || hasThreadPins ? layerOverObjects : undefined}
              threadTool={discussions?.threadTool.canPlace
                ? discussionsInEditor?.threadTool
                : undefined}
              threadsSwitch={discussions?.isOffered
                ? discussionsInEditor?.threadsSwitch
                : undefined}
              bubbleOverCanvas={isPuttingThread || isPinOpen ? bubbleOverCanvas : undefined}
              onEmptyCanvasClick={() => {
                discussions?.threadTool.close();
                discussions?.openCanvasThread.close();
              }}
              lineOverCanvas={choosingDiscussions ? choosingLine : undefined}
              frameAroundCanvas={followingFrame}
              {followersInBar}
            />
          {/snippet}
        </CodeSplit>
      </main>

      {#if layout.isRightPanelOpen && !layout.isPresenting}
        {#snippet issuesTab()}
          <IssuesPanel {issues} onLocateTable={locateTable} />
        {/snippet}
        {#snippet historyTab()}
          {#await loadHistoryPanel() then { default: HistoryPanel }}
            <HistoryPanel
              versions={versionHistory?.versions}
              isLoading={versionHistory?.isLoading ?? true}
              problem={versionHistory?.problem}
              readOnlyReason={versionsReadOnlyReason()}
              isTaggingKept={taggingRefusal() === null}
              onTag={() => openVersionDialog({ kind: "tag" })}
              onOpenPreview={isKeptNowhere
                ? undefined
                : (version) => openVersionPage(place.versionPath(diagramId, version.id))}
              newerVersionIds={versionHistory?.newerVersionIds}
              onRestore={(version) => openVersionDialog({ kind: "restore", version })}
              onCompare={(version) => void compareWithCurrent(version.id)}
              onDelete={(version) => openVersionDialog({ kind: "delete", version })}
            />
          {/await}
        {/snippet}
        {#snippet discussionsTab()}
          {#if discussionsInEditor && discussions}
            <discussionsInEditor.DiscussionsTab
              {discussions}
              openCount={session.openCount}
              onShowOnCanvas={showDiscussedObject}
              whenCanvasShown={(then) => void withCanvasShown(layout, then)}
            />
          {/if}
        {/snippet}
        {#snippet threadsTab()}
          {#if discussionsInEditor && discussions}
            <discussionsInEditor.CanvasThreadsTab {discussions} openCount={session.openCount} />
          {/if}
        {/snippet}
        {#snippet proposalsTab()}
          {#if proposalsInEditor && proposals}
            <proposalsInEditor.ProposalsTab {proposals} words={proposalsInEditor.tabWords} />
          {/if}
        {/snippet}
        {#snippet assistantTab()}
          {#if assistantInEditor && assistant}
            <assistantInEditor.AssistantTab
              {assistant}
              words={assistantInEditor.tabWords}
              tables={index.tables}
              groups={index.groups}
              onLocateTable={(tableId) => void withCanvasShown(layout, () => locateTable(tableId))}
            />
          {/if}
        {/snippet}
        <RightPanel
          tabs={[
            {
              id: "issues",
              label: messages.issues,
              count: issues.length,
              content: issuesTab,
              isKeptWhileHidden: true,
            },
            { id: "history", label: messages.historyTab, content: historyTab },
            ...(discussionsInEditor && discussions?.isOffered
              ? [
                  {
                    id: "discussions" as const,
                    label: discussionsInEditor.label,
                    ...(discussions.summary.unreadCount > 0
                      ? {
                          count: discussions.summary.unreadCount,
                          countNote: discussionsInEditor.unreadNote,
                        }
                      : {}),
                    content: discussionsTab,
                  },
                  {
                    id: "threads" as const,
                    label: discussionsInEditor.threadsLabel,
                    ...(discussions.summary.unreadCanvasThreadCount > 0
                      ? {
                          count: discussions.summary.unreadCanvasThreadCount,
                          countNote: discussionsInEditor.unreadThreadsNote,
                        }
                      : {}),
                    content: threadsTab,
                  },
                ]
              : []),
            ...(proposalsInEditor && proposals?.isOffered
              ? [
                  {
                    id: "proposals" as const,
                    label: proposalsInEditor.label,
                    ...(proposals.openCount > 0
                      ? { count: proposals.openCount, countNote: proposalsInEditor.openNote }
                      : {}),
                    content: proposalsTab,
                  },
                ]
              : []),
            ...(assistantInEditor && assistant?.isOffered
              ? [
                  {
                    id: "assistant" as const,
                    label: assistantInEditor.label,
                    content: assistantTab,
                  },
                ]
              : []),
          ]}
        />
      {/if}
    </div>

    {#snippet memorySummary()}
      <MemorySummary snapshot={memoryMonitor.snapshot} {passedLimits} />
    {/snippet}
    {#if !layout.isPresenting}
      <EditorStatusBar
        dialect={messages.dialectNames[controller.dialect as Dialect] ?? controller.dialect}
        tableCount={session.counts.tables}
        columnCount={session.counts.columns}
        relationshipCount={session.counts.relationships}
        warningCount={issues.length}
        memorySummary={layout.isMemorySummaryVisible ? memorySummary : undefined}
      >
        {#snippet dialectControl()}
          {#if dialectActions.canChangeDialect}
            <DialectMenu
              dialect={controller.dialect}
              dialects={switchableDialects}
              isDisabled={!isSchemaEditable()}
              onChangeDialect={(dialect) => void dialectActions.changeDialect(dialect)}
            />
          {:else}
            <span class="rounded border px-1.5 text-foreground">
              {messages.dialectNames[controller.dialect as Dialect] ?? controller.dialect}
            </span>
          {/if}
        {/snippet}
      </EditorStatusBar>
    {/if}

    <DiagramSettingsDialog
      {controller}
      {isOnServer}
      access={access?.allowed.manageAccess ? access : null}
      serverDiagramId={serverStorage === null ? null : diagramId}
      codeRelationshipsProblem={schemaPause()}
      isOpen={isSettingsOpen}
      onClose={() => (isSettingsOpen = false)}
    />
    {#if access?.hasOpenedDialog && loadManageAccessDialog}
      {#await loadManageAccessDialog() then { default: ManageAccessDialog }}
        <ManageAccessDialog {access} />
      {/await}
    {/if}
    <ShortcutsSheet
      isOpen={isShortcutsSheetOpen}
      onOpenChange={(isOpen) => (isShortcutsSheetOpen = isOpen)}
      hasSaveAs={!isOnServer}
      addedSection={discussions
        ? discussionsInEditor?.shortcutSection(discussions.threadTool.canPlace)
        : undefined}
    />
    <AboutDialog
      isOpen={isAboutDialogOpen}
      onOpenChange={(isOpen) => (isAboutDialogOpen = isOpen)}
    />
    <ExportDialog
      source={exportSource}
      {diagramName}
      tableTotal={session.counts.tables}
      groups={exportGroups}
      selectedTableIds={exportSelectedTableIds}
      formatId={layout.exportFormat}
      onChooseFormat={(formatId) => layout.chooseExportFormat(formatId)}
      isOpen={layout.isExportDialogOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          layout.closeExport();
        }
      }}
    />
    {#if takeToAi.Dialog}
      <takeToAi.Dialog
        source={takeToAiSource}
        selection={selectionToTake}
        tableTotal={session.counts.tables}
        revision={session.revision}
        answerPorts={isChangeAllowed() && !session.isReadOnly && lockReason() === null
          ? answerPorts
          : null}
        isOpen={takeToAi.isOpen}
        onClose={takeToAi.close}
      />
    {/if}
    <ImportDialog
      flow={importFlow}
      diagramDialect={controller.dialect as Dialect}
      dialects={["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"]}
      isOpen={layout.isImportDialogOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          void importFlow.close();
          layout.closeImport();
        }
      }}
    />
    <CommandPalette
      isOpen={isCommandPaletteOpen}
      onOpenChange={(isOpen) => (isCommandPaletteOpen = isOpen)}
      actions={paletteActions}
      tables={paletteTables}
      findColumns={findPaletteColumns}
      {diagramSwitch}
      onGoToTable={(tableId) => {
        canvas.callbacks.revealTableInList(tableId);
        locateTable(tableId);
      }}
      onGoToColumn={(tableId, columnId) => {
        locateTable(tableId);
        canvas.callbacks.editColumn(tableId, columnId);
      }}
    />
    <RevisionConflictDialog
      isOpen={controller.isConflictDialogOpen}
      isBusy={isAnsweringConflict}
      words={isServerMode && controller.conflictQuestion?.isAfterBeingAway
        ? liveMessages.changedWhileAway
        : undefined}
      onReload={() => void answerConflict(diagramCommands.reloadStoredVersion)}
      onSaveAsCopy={() => void answerConflict(diagramCommands.saveChangesAsCopy)}
      onClose={() => diagramCommands.closeConflictQuestion()}
    />
    {#if liveSaving && liveSaving.refusedChanges.length > 0 && loadRefusedChangesDialog}
      {#await loadRefusedChangesDialog() then RefusedChangesDialog}
        <RefusedChangesDialog
          changes={liveSaving.refusedChanges}
          onClose={() => liveSaving?.closeRefusedChanges()}
          onSaveAsCopy={liveSaving.lockedOut.length > 0
            ? () => void answerConflict(saveLockedOutAsCopy)
            : undefined}
          isBusy={isAnsweringConflict}
        />
      {/await}
    {/if}
    {#if liveSaving?.keptCode && loadKeptCodeRestorer && controller.status === "ready"}
      {@const kept = liveSaving.keptCode}
      {#await loadKeptCodeRestorer() then KeptCodeRestorer}
        <KeptCodeRestorer
          {kept}
          code={codePaneState}
          isEditable={isEditable()}
          showCode={() => showCodeBesideCanvas(layout)}
          onDone={() => liveSaving?.keptCodeDone()}
        />
      {/await}
    {/if}
    <FileChangedDialog
      isOpen={controller.fileChangedQuestion !== null}
      fileName={controller.fileChangedQuestion?.fileName ?? ""}
      place={controller.fileChangedQuestion?.place}
      refusal={controller.fileChangedQuestion?.refusal}
      onOverwrite={() => void diagramCommands.overwriteChangedFile()}
      onOpenFileVersion={() => void diagramCommands.openFileVersion()}
      onSaveAsCopy={() => {
        diagramCommands.cancelFileChanged();
        void answerConflict(diagramCommands.saveChangesAsCopy);
      }}
      onCancel={() => diagramCommands.cancelFileChanged()}
    />
    {#if controller.mergeQuestion}
      {@const question = controller.mergeQuestion}
      {#await loadMergeDialog() then { default: MergeDialog }}
        <MergeDialog
          isOpen
          fileName={question.source.name}
          place={question.source.place}
          mergedCount={question.mergedCount}
          conflicts={question.conflicts}
          isOtherTextLeftOut={question.isOtherTextLeftOut}
          choices={question.choices}
          onChoose={(conflictKey, side) => question.choose(conflictKey, side)}
          onChooseAll={(side) => question.chooseAll(side)}
          onMerge={() => void diagramCommands.answerMerge("merge")}
          onOverwrite={() => void diagramCommands.answerMerge("overwrite")}
          onOpenFileVersion={() => void diagramCommands.answerMerge("open_file_version")}
          onCancel={() => void diagramCommands.answerMerge("cancel")}
        />
      {/await}
    {/if}
    <!-- Static mode's save places (D2 of the server-saving plan): the server build has none. -->
    {#if !isOnServer}
      <SaveAsDialog
        isOpen={layout.isSaveAsDialogOpen}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            layout.closeSaveAs();
          }
        }}
        {diagramName}
        places={savePlacesFor(storage.files.canChooseFolders)}
        lastPlace={savingPreferences.lastSavePlace}
        onSave={(choice) => void diagramCommands.saveAs(choice)}
      />
      <ReplaceFileDialog
        isOpen={controller.replaceQuestion !== null}
        fileName={controller.replaceQuestion?.fileName ?? ""}
        folderName={controller.replaceQuestion?.folderName ?? ""}
        onReplace={() => void diagramCommands.replaceFile()}
        onCancel={() => diagramCommands.cancelReplace()}
      />
    {/if}
    <!-- The server build's Preferences has no Saving section (CV-25.1, D2). -->
    <PreferencesDialog
      isOpen={isPreferencesOpen}
      onOpenChange={(isOpen) => (isPreferencesOpen = isOpen)}
      preferences={savingPreferences}
      canWriteFiles={storage.files.canChooseFolders}
      {viewPreferences}
      agentToolsPreference={isKeptNowhere ? undefined : agentToolsPreference}
      isSavingShown={!isOnServer}
    />
    <SavedDiagramsDialog
      isOpen={isSavedDiagramsDialogOpen}
      onOpenChange={(isOpen) => (isSavedDiagramsDialogOpen = isOpen)}
      diagrams={savedDiagrams}
      {now}
      currentDiagramId={diagramId}
      onOpen={openSavedDiagram}
      {isOnServer}
    />
    <MakeCopyDialog
      isOpen={isMakeCopyOpen}
      onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
      {diagramName}
      diagrams={copyTargets}
      currentDiagramId={diagramId}
      {accountPlaces}
      onMakeCopy={(choice) => {
        isMakeCopyOpen = false;
        void diagramCommands.makeCopyAs(choice);
      }}
    />
    <OpenWithUnsavedChangesDialog
      isOpen={pendingOpen !== null}
      {diagramName}
      canSave={diagramCommands.canSave()}
      onCancel={() => (pendingOpen = null)}
      onOpenInNewWindow={openInNewWindow}
      onDiscardAndOpen={discardAndOpen}
      onSaveAndOpen={() => void saveAndOpen()}
    />
    {#if discussionsInEditor}
      <discussionsInEditor.LeaveUnsentTextDialog
        isOpen={afterUnsentText !== null}
        onStay={() => (afterUnsentText = null)}
        onLeave={giveUpUnsentText}
      />
    {/if}

    <LeaveWithoutSavingDialog
      isOpen={pendingLeaveUrl !== null && !isSavingToLeave}
      {diagramName}
      canSave={diagramCommands.canSave()}
      onStay={stayInEditor}
      onLeave={leaveWithoutSaving}
      onSaveAndLeave={saveAndLeave}
      {isOnServer}
    />

    {@render overEditor?.()}

    <p class="sr-only" aria-live="polite">{announcer.message}</p>
  </div>
{/if}

{#if accountMove && SaveToAccount}
  <SaveToAccount
    {diagramId}
    {controller}
    isBackFromSigningIn={accountMove.isBackFromSigningIn}
    leaveTo={(address) => {
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by save-to-account.svelte
      return goto(address);
    }}
    onStay={() => (accountMove = null)}
  />
{/if}

{#if isOpenedLinkLogNeeded}
  {#await loadOpenedLinkLog() then { default: OpenedLinkLog }}
    <OpenedLinkLog
      reading={isEditorCovered || isCompareRequested ? null : openedLinkReading}
      title={openedLogTitle}
      onClose={() => (openedLinkReading = null)}
    />
  {/await}
{/if}

<!-- Outside the editor's own block, so Tag a version keeps its name and note while a question it
     led to opens the saved diagram or the file's version again (VH-01.2). -->
{#if areVersionDialogsNeeded}
  {#await loadVersionDialogs() then { default: VersionDialogs }}
    <VersionDialogs
      openDialog={controller.status === "ready" || controller.status === "loading"
        ? versionDialog
        : null}
      onClose={() => (versionDialog = null)}
      onTag={tagVersion}
      onRestore={restoreVersion}
      onDelete={deleteVersion}
      newerVersionIds={versionHistory?.newerVersionIds}
      otherEditors={presence ? namesOfEditors(presence.others.people) : []}
    />
  {/await}
{/if}
