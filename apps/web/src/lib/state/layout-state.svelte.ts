// LayoutState (11-ui-architecture.md, State): the editor's panels, tabs and view switches, kept
// per user in browser storage (NV-01). Shared by the editor and the design preview, so the shell
// (top bar, menu bar, left panel) reads one class whichever of the two runs.
import { getContext, setContext } from "svelte";
import { MediaQuery } from "svelte/reactivity";

import {
  defaultExportFormatId,
  isExportFormatId,
  type ExportFormatId,
} from "#lib/features/import-export/export-formats.ts";
import type { LineLabels } from "#lib/features/canvas-ui/line-label.ts";
import { PresentationDrawing } from "#lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts";
import { browserRememberedValues, type RememberedValues } from "#lib/storage/remembered-values.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export type LeftPanelTab = "tables" | "inspector";
export type RightPanelTab =
  "issues" | "history" | "discussions" | "threads" | "proposals" | "assistant";
export type EditorView = "canvas" | "code" | "split";
/** The canvas grid (CV-02.3): the design preview's blueprint lines, or dots. */
export type GridStyle = "lines" | "dots";
const rightPanelTabs: readonly RightPanelTab[] = [
  "issues",
  "history",
  "discussions",
  "threads",
  "proposals",
  "assistant",
];
/** Which columns the canvas draws (CV-22): every column, key columns only, or names only. */
export type ColumnDisplay = "all" | "keys" | "names";

type RememberedLayout = {
  view: EditorView;
  codeEditorWidth: number;
  leftPanelTab: LeftPanelTab;
  leftPanelWidth: number;
  isLeftPanelOpen: boolean;
  isRightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  isMinimapOpen: boolean;
  isLinkDetailsShown: boolean;
  areCommentsShown: boolean;
  areCommentFieldsShown: boolean;
  areOtherCursorsShown: boolean;
  areDiscussionBadgesShown: boolean;
  areThreadsShown: boolean;
  isRelationshipPopupExpanded: boolean;
  isNoteToolbarShown: boolean;
  isSnapToGridOn: boolean;
  gridStyle: GridStyle;
  areCanvasTipsHidden: boolean;
  /**
   * The choice of View > Memory and performance. Before it was on by default (2027-01-02) it was kept
   * as `isMemoryPanelShown`, also for people who never chose it, so that one is not read any more.
   */
  isMemorySummaryShown: boolean;
  exportFormat: ExportFormatId;
};

export const leftPanelMinimumWidth = 300;
export const leftPanelMaximumWidth = 560;
/** What the code editor and the canvas each keep at least in Split (CM-01.2). */
export const splitSideMinimumWidth = 280;
/** In the order of the top bar's switch (CM-02.1). */
export const editorViews: readonly EditorView[] = ["canvas", "code", "split"];
const codeEditorDefaultWidth = 480;
/** Moves snap to half a grid cell (CV-14). */
export const snapStep = 12;
const leftPanelDefaultWidth = 360;
const layoutStorageKey = storageName("dbtablesketch.editor-layout");
const contextKey = Symbol("layout-state");

function readRememberedLayout(values: RememberedValues | null): Partial<RememberedLayout> {
  try {
    const storedLayout = values?.getItem(layoutStorageKey);
    return storedLayout ? (JSON.parse(storedLayout) as Partial<RememberedLayout>) : {};
  } catch {
    return {};
  }
}

/** Panels start open only where they fit beside the canvas (the md and lg breakpoints). */
function isScreenAtLeast(width: number): boolean {
  return typeof window !== "undefined" && window.matchMedia(`(min-width: ${width}px)`).matches;
}

function clampPanelWidth(width: number): number {
  return Math.min(leftPanelMaximumWidth, Math.max(leftPanelMinimumWidth, Math.round(width)));
}

export class LayoutState {
  /** The view that was chosen (CM-02.3); `shownView` is the one on the page. */
  view = $state<EditorView>("canvas");
  /** The code editor's width in Split (CM-01.2), kept also where the window has less room. */
  codeEditorWidth = $state(codeEditorDefaultWidth);
  leftPanelTab = $state<LeftPanelTab>("tables");
  leftPanelWidth = $state(leftPanelDefaultWidth);
  isLeftPanelOpen = $state(true);
  isRightPanelOpen = $state(true);
  /**
   * The right panel's tab (NV-04.1): Issues, History with the diagram's versions, Discussions,
   * Threads, Proposals, or the assistant. The panel shows Issues where the chosen one is not offered, as the
   * last four without a server.
   */
  rightPanelTab = $state<RightPanelTab>("issues");
  isMinimapOpen = $state(true);
  isSnapToGridOn = $state(true);
  /** Lines by default, as the design preview draws the canvas (CV-02.3, owner 2026-12-02). */
  gridStyle = $state<GridStyle>("lines");
  /** Whether the empty canvas's first-run tips were hidden (CV-24); remembered in this browser. */
  areCanvasTipsHidden = $state(false);
  /** Whether linked columns show their relationship chips in the Tables list. */
  isLinkDetailsShown = $state(false);
  /** Whether table and column comments show on the canvas under their header and rows (CO-12.3). */
  areCommentsShown = $state(false);
  /**
   * The person's own Show comments choice, the one remembered in this browser. A diagram with
   * Table comments collapsed hides comments without changing it (DM-05.5).
   */
  #rememberedCommentsShown = false;
  /** Whether every column in the Tables list shows its comment field (CO-12). */
  areCommentFieldsShown = $state(false);
  /** Whether the pointers and the cursors of the others who are here show (RT-02.9), on a server. */
  areOtherCursorsShown = $state(true);
  /** Whether what is discussed has a badge on the canvas (DS-08.1), on a server. */
  areDiscussionBadgesShown = $state(true);
  /** Whether the canvas threads have their pins on the canvas (DS-13.5), on a server. */
  areThreadsShown = $state(true);
  /** Whether the relationship popup shows every option or only the kind (RL-03). */
  isRelationshipPopupExpanded = $state(false);
  /**
   * Set when a column's "Edit link to ..." opens the relationship popup from the keyboard
   * (TH-04.1): the popup focuses its selected kind once it shows, then clears it. Not remembered.
   */
  isRelationshipPopupFocusWanted = $state(false);
  /** Whether a selected note shows its color, size and delete toolbar (SN-02, SN-03). */
  isNoteToolbarShown = $state(false);
  /**
   * Whether the memory and performance summary is on (PF-02.1, D12): it is by default, and View >
   * Memory and performance turns it off, remembered with the layout. `isMemorySummaryVisible` says
   * whether it is on the page.
   */
  isMemoryPanelShown = $state(true);
  /** Whether the export dialog is open (EX-01). */
  isExportDialogOpen = $state(false);
  /** Whether the import dialog is open (IM-01). */
  isImportDialogOpen = $state(false);
  /** Whether the Save as dialog is open (PG-11.1). */
  isSaveAsDialogOpen = $state(false);
  /** Whether the Reset all positions confirmation is open (CV-05.1, the canvas `...` menu). */
  isResetPositionsDialogOpen = $state(false);
  /**
   * Focus mode (CV-21, F): tables not linked to the selected ones are dimmed. Not remembered,
   * as in the design preview.
   */
  isFocusModeOn = $state(false);
  /**
   * The canvas's column display (CV-22, the canvas `...` menu): only the drawing changes. Not
   * remembered, as in the design preview.
   */
  columnDisplay = $state<ColumnDisplay>("all");
  /**
   * What relationship lines are labelled with (RL-10.3, the canvas `...` menu): nothing, their
   * kind or their constraint name. Not remembered, as in the design preview.
   */
  lineLabels = $state<LineLabels>("none");
  /** The format the export dialog shows: the one picked from the menu, or the last one used. */
  exportFormat = $state<ExportFormatId>(defaultExportFormatId);
  /**
   * Presentation mode (CV-20): the canvas alone, read-only, with drawing tools. Drawings are
   * gone when it ends. Not remembered. Each editor starts it its own way (clearing its
   * selection, fitting its view); stopping is the same for both.
   */
  isPresenting = $state(false);
  presentation = new PresentationDrawing();

  readonly #isRemembered: boolean;
  readonly #rememberedValues: RememberedValues | null;
  /**
   * Whether the editor and the canvas fit beside each other, and the memory summary beside the counts
   * of the status bar: not on a phone.
   */
  readonly #isWide =
    typeof window === "undefined" ? { current: true } : new MediaQuery("min-width: 768px", true);

  /**
   * `isRemembered: false` starts with the layout this browser remembers and leaves it as it is,
   * for a page that writes nothing (a version's page, VH-03.2).
   */
  constructor({
    isRemembered = true,
    rememberedValues = browserRememberedValues(),
  }: { isRemembered?: boolean; rememberedValues?: RememberedValues | null } = {}) {
    this.#isRemembered = isRemembered;
    this.#rememberedValues = rememberedValues;
    const rememberedLayout = readRememberedLayout(rememberedValues);
    this.view = editorViews.find((view) => view === rememberedLayout.view) ?? "canvas";
    this.codeEditorWidth = Math.max(
      splitSideMinimumWidth,
      rememberedLayout.codeEditorWidth ?? codeEditorDefaultWidth,
    );
    this.leftPanelTab = rememberedLayout.leftPanelTab ?? "tables";
    this.leftPanelWidth = clampPanelWidth(rememberedLayout.leftPanelWidth ?? leftPanelDefaultWidth);
    this.isLeftPanelOpen = isScreenAtLeast(768) && (rememberedLayout.isLeftPanelOpen ?? true);
    this.isRightPanelOpen = isScreenAtLeast(1024) && (rememberedLayout.isRightPanelOpen ?? true);
    this.rightPanelTab =
      rightPanelTabs.find((tab) => tab === rememberedLayout.rightPanelTab) ?? "issues";
    this.isMinimapOpen = rememberedLayout.isMinimapOpen ?? isScreenAtLeast(768);
    this.isLinkDetailsShown = rememberedLayout.isLinkDetailsShown ?? false;
    this.#rememberedCommentsShown = rememberedLayout.areCommentsShown ?? false;
    this.areCommentsShown = this.#rememberedCommentsShown;
    this.areCommentFieldsShown = rememberedLayout.areCommentFieldsShown ?? false;
    this.areOtherCursorsShown = rememberedLayout.areOtherCursorsShown ?? true;
    this.areDiscussionBadgesShown = rememberedLayout.areDiscussionBadgesShown ?? true;
    this.areThreadsShown = rememberedLayout.areThreadsShown ?? true;
    this.isRelationshipPopupExpanded = rememberedLayout.isRelationshipPopupExpanded ?? false;
    this.isNoteToolbarShown = rememberedLayout.isNoteToolbarShown ?? false;
    this.isSnapToGridOn = rememberedLayout.isSnapToGridOn ?? true;
    this.gridStyle = rememberedLayout.gridStyle === "dots" ? "dots" : "lines";
    this.areCanvasTipsHidden = rememberedLayout.areCanvasTipsHidden === true;
    this.isMemoryPanelShown = rememberedLayout.isMemorySummaryShown ?? true;
    this.exportFormat = isExportFormatId(rememberedLayout.exportFormat)
      ? rememberedLayout.exportFormat
      : defaultExportFormatId;
  }

  /** Whether Split is offered: a phone has no room for it. */
  get isSplitOffered(): boolean {
    return this.#isWide.current;
  }

  /** Whether the status bar shows the memory summary: on, with room for it, and not while presenting. */
  get isMemorySummaryVisible(): boolean {
    return this.isMemoryPanelShown && this.#isWide.current && !this.isPresenting;
  }

  /**
   * The view on the page: the chosen one, but the canvas while presenting (CV-20.1) and for Split
   * where there is no room for it.
   */
  get shownView(): EditorView {
    if (this.isPresenting || (this.view === "split" && !this.isSplitOffered)) {
      return "canvas";
    }
    return this.view;
  }

  setView(view: EditorView) {
    this.view = view;
    this.rememberLayout();
  }

  setCodeEditorWidth(width: number) {
    this.codeEditorWidth = Math.max(splitSideMinimumWidth, Math.round(width));
    this.rememberLayout();
  }

  /** Opens the export dialog on a format, or on the last format used (File > Export..., Mod+E). */
  openExport(formatId?: ExportFormatId) {
    if (formatId) {
      this.chooseExportFormat(formatId);
    }
    this.isExportDialogOpen = true;
  }

  closeExport() {
    this.isExportDialogOpen = false;
  }

  /** Opens the Save as dialog (File > Save as..., Mod+Shift+S, PG-11.1). */
  openSaveAs() {
    this.isSaveAsDialogOpen = true;
  }

  closeSaveAs() {
    this.isSaveAsDialogOpen = false;
  }

  /** Opens the import dialog (File > Import..., Mod+I). */
  openImport() {
    this.isImportDialogOpen = true;
  }

  closeImport() {
    this.isImportDialogOpen = false;
  }

  chooseExportFormat(formatId: ExportFormatId) {
    this.exportFormat = formatId;
    this.rememberLayout();
  }

  toggleNoteToolbar() {
    this.isNoteToolbarShown = !this.isNoteToolbarShown;
    this.rememberLayout();
  }

  toggleMemoryPanel() {
    this.isMemoryPanelShown = !this.isMemoryPanelShown;
    this.rememberLayout();
  }

  toggleRelationshipPopupExpanded() {
    this.isRelationshipPopupExpanded = !this.isRelationshipPopupExpanded;
    this.rememberLayout();
  }

  toggleOtherCursors() {
    this.areOtherCursorsShown = !this.areOtherCursorsShown;
    this.rememberLayout();
  }

  toggleDiscussionBadges() {
    this.areDiscussionBadgesShown = !this.areDiscussionBadgesShown;
    this.rememberLayout();
  }

  setThreadsShown(areShown: boolean) {
    this.areThreadsShown = areShown;
    this.rememberLayout();
  }

  toggleCommentFields() {
    this.areCommentFieldsShown = !this.areCommentFieldsShown;
    this.rememberLayout();
  }

  toggleComments() {
    this.setCommentsShown(!this.areCommentsShown);
  }

  toggleLinkDetails() {
    this.isLinkDetailsShown = !this.isLinkDetailsShown;
    this.rememberLayout();
  }

  showLeftPanelTab(tab: LeftPanelTab) {
    this.leftPanelTab = tab;
    this.isLeftPanelOpen = true;
    this.rememberLayout();
  }

  /** Open the Tables tab and focus its search box (NV-07). */
  focusTableSearch() {
    this.showLeftPanelTab("tables");
    requestAnimationFrame(() => document.getElementById("tables-search")?.focus());
  }

  setLeftPanelTab(tab: LeftPanelTab) {
    this.leftPanelTab = tab;
    this.rememberLayout();
  }

  setLeftPanelWidth(width: number) {
    this.leftPanelWidth = clampPanelWidth(width);
    this.rememberLayout();
  }

  toggleLeftPanel() {
    this.isLeftPanelOpen = !this.isLeftPanelOpen;
    this.rememberLayout();
  }

  setRightPanelOpen(isOpen: boolean) {
    this.isRightPanelOpen = isOpen;
    this.rememberLayout();
  }

  setRightPanelTab(tab: RightPanelTab) {
    this.rightPanelTab = tab;
    this.rememberLayout();
  }

  /** Opens the right panel at a tab (NV-04.2). */
  showRightPanelTab(tab: RightPanelTab) {
    this.rightPanelTab = tab;
    this.isRightPanelOpen = true;
    this.rememberLayout();
  }

  toggleMinimap() {
    this.isMinimapOpen = !this.isMinimapOpen;
    this.rememberLayout();
  }

  /**
   * Shows or hides every comment on the canvas (CO-12.3); remembered per user. A person's own
   * toggle is their remembered choice, even on a diagram with comments collapsed.
   */
  setCommentsShown(isShown: boolean) {
    this.areCommentsShown = isShown;
    this.#rememberedCommentsShown = isShown;
    this.rememberLayout();
  }

  /**
   * Shows comments as the open diagram says (DM-05.5): hidden when it has Table comments
   * collapsed, otherwise the remembered choice. Not remembered.
   */
  showCommentsAsDiagramSays(areCommentsCollapsed: boolean) {
    this.areCommentsShown = areCommentsCollapsed ? false : this.#rememberedCommentsShown;
  }

  setGridStyle(gridStyle: GridStyle) {
    this.gridStyle = gridStyle;
    this.rememberLayout();
  }

  hideCanvasTips() {
    this.areCanvasTipsHidden = true;
    this.rememberLayout();
  }

  setColumnDisplay(columnDisplay: ColumnDisplay) {
    this.columnDisplay = columnDisplay;
  }

  setLineLabels(lineLabels: LineLabels) {
    this.lineLabels = lineLabels;
  }

  /** Leaves presentation mode: drawings are gone (CV-20.7) and so is full screen (CV-20.9). */
  stopPresenting() {
    this.isPresenting = false;
    this.presentation.reset();
    // Full screen entered from the presentation bar ends with it.
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen?.();
    }
  }

  toggleFocusMode() {
    this.isFocusModeOn = !this.isFocusModeOn;
  }

  toggleSnapToGrid() {
    this.isSnapToGridOn = !this.isSnapToGridOn;
    this.rememberLayout();
  }

  /** The grid the core puts positions on: the snap step when snapping is on, else null. */
  get gridStep(): number | null {
    return this.isSnapToGridOn ? snapStep : null;
  }

  /** Rounds a canvas position to the snap step when snapping is on. */
  snap(position: number): number {
    return this.isSnapToGridOn ? Math.round(position / snapStep) * snapStep : position;
  }

  protected rememberLayout() {
    if (!this.#isRemembered) {
      return;
    }
    const layout: RememberedLayout = {
      view: this.view,
      codeEditorWidth: this.codeEditorWidth,
      leftPanelTab: this.leftPanelTab,
      leftPanelWidth: this.leftPanelWidth,
      isLeftPanelOpen: this.isLeftPanelOpen,
      isRightPanelOpen: this.isRightPanelOpen,
      rightPanelTab: this.rightPanelTab,
      isMinimapOpen: this.isMinimapOpen,
      isLinkDetailsShown: this.isLinkDetailsShown,
      areCommentsShown: this.#rememberedCommentsShown,
      areCommentFieldsShown: this.areCommentFieldsShown,
      areOtherCursorsShown: this.areOtherCursorsShown,
      areDiscussionBadgesShown: this.areDiscussionBadgesShown,
      areThreadsShown: this.areThreadsShown,
      isRelationshipPopupExpanded: this.isRelationshipPopupExpanded,
      isNoteToolbarShown: this.isNoteToolbarShown,
      isSnapToGridOn: this.isSnapToGridOn,
      gridStyle: this.gridStyle,
      areCanvasTipsHidden: this.areCanvasTipsHidden,
      isMemorySummaryShown: this.isMemoryPanelShown,
      exportFormat: this.exportFormat,
    };
    try {
      this.#rememberedValues?.setItem(layoutStorageKey, JSON.stringify(layout));
    } catch {
      // Storage can be blocked (private windows); the layout then lasts for this visit only.
    }
  }
}

export function provideLayoutState<State extends LayoutState>(layout: State): State {
  return setContext(contextKey, layout);
}

export function useLayoutState(): LayoutState {
  return getContext<LayoutState>(contextKey);
}
