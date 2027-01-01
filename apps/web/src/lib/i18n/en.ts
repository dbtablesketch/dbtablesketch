// Every user-facing string, in one place from the start (11-ui-architecture.md, Strings and
// localization), so adding languages later (TH-02) does not mean rewriting components.
import { diagramLockMessages } from "./diagram-lock-messages.ts";

/** A dashboard card's table count: "Empty diagram", "1 table" or "7 tables" (DM-01.7). */
function describeDashboardTableCount(count: number): string {
  return count === 0 ? "Empty diagram" : `${count} ${count === 1 ? "table" : "tables"}`;
}

export const messages = {
  appName: "DBTableSketch",
  website: "Website",
  toWebsite: "Go to the DBTableSketch website",
  tagline: "Design database diagrams by drawing or by writing DBML.",
  versionLabel: (version: string, channel: string) => `Version ${version} (${channel})`,
  toggleTheme: "Toggle light and dark theme",
  editorComingSoon: "The diagram editor is coming soon.",
  editorTitle: (diagramId: string) => `Diagram ${diagramId}`,
  backToDiagrams: "Back to your diagrams",
  starOnGitHub: "Star on GitHub",
  sourceCode: "Source code",

  // Diagram list (/)
  yourDiagrams: "Your diagrams",
  diagramsStoredLocally: "Diagrams are kept in this browser. Nothing is uploaded.",
  /** Server mode's words for the list (D2 of the server-saving plan). */
  diagramsStoredOnServer: "Diagrams are saved on this server.",
  newDiagram: "New diagram",
  openFile: "Open file",
  /** The link to /tools (IM-12.4); the pages' own words are in tools-messages.ts. */
  tools: "Tools",
  dropFileHint:
    "or drop a .dbts.json file, or an image or HTML file exported with its diagram, anywhere on the page",
  storageNote:
    "This browser may clear diagrams saved here when the disk runs low. To keep a copy, use Save as > This device or Download in the editor.",
  tableCount: (count: number) => `${count} ${count === 1 ? "table" : "tables"}`,
  designPreviewBadge: "design preview",
  savedAgo: (when: string) => `saved ${when}`,
  loadingDiagrams: "Loading your diagrams...",
  noDiagramsYet: "No diagrams in this browser yet",
  noDiagramsHint: "Diagrams you save appear here. They stay in this browser until you delete them.",
  templates: {
    title: "Templates",
    hint: "Choose one to open it as a diagram of your own. Choose it again for a fresh copy.",
    creating: "Creating...",
    creatingFrom: (templateName: string) => `Creating ${templateName}...`,
    /** The question where, on a server for a person in a team (TP-01.7). */
    placeTitle: (templateName: string) => `New diagram from ${templateName}`,
    placeDescription: "The template opens as a new diagram, saved on this server.",
  },
  diagramActions: (diagramName: string) => `Actions for ${diagramName}`,
  renameDiagram: "Rename",
  deleteDiagram: "Delete",
  dialectNames: {
    mysql: "MySQL",
    mariadb: "MariaDB",
    postgresql: "PostgreSQL",
    sqlserver: "SQL Server",
    sqlite: "SQLite",
  },
  renameDialog: {
    title: "Rename diagram",
    description: "The new name is saved in this browser right away.",
    nameLabel: "Name",
    rename: "Rename",
    cancel: "Cancel",
  },
  newDiagramDialog: {
    title: "New diagram",
    descriptions: {
      device: "An empty diagram, saved as a file in a folder you choose next.",
      browser: "An empty diagram, saved in this browser right away.",
      later: "An empty diagram, kept as a recovery draft until you save it.",
    },
    nameLabel: "Name",
    defaultName: "Untitled diagram",
    dialectLabel: "Database",
    create: "Create",
    cancel: "Cancel",
    notCreated: "The diagram was not created",
  },
  /** Server mode's New diagram, the launchpad (DM-07.1); name, dialect and buttons as above. */
  launchpad: {
    title: "New diagram",
    description: "An empty diagram, an import or a file, saved on this server.",
    startLabel: "Start with",
    starts: {
      empty: "Empty",
      import_sql: "Import SQL, DBML or schema.rb",
      open_file: "Open a file (.dbts.json, .html, .png or .svg)",
    },
    notCreated: "The diagram was not created.",
    chooseFile: "Choose a file",
    noFileChosen: "No file chosen",
    fileDetails: "The name and database come from the file. Rename the diagram in the editor.",
    fileIsImport: (fileName: string) =>
      `${fileName} is a file to import. Choose Import SQL, DBML or schema.rb to start from it.`,
    importedFileWaits: (fileName: string) =>
      `${fileName} waits in the Import dialog once the diagram is created.`,
  },
  driverLink: {
    unknownDriver: (driver: string) =>
      `"${driver}" is not a database DBTableSketch knows, so the new diagram uses MySQL.`,
  },
  deleteDialog: {
    title: (diagramName: string) => `Delete "${diagramName}"?`,
    description:
      "The diagram is removed from this browser, with its unsaved changes. This cannot be undone. Files you saved to your computer are not touched.",
    delete: "Delete",
    cancel: "Cancel",
  },
  diagramRenamed: (diagramName: string) => `Renamed to "${diagramName}"`,
  diagramDeleted: (diagramName: string) => `Deleted "${diagramName}"`,
  /** Why browser storage failed (PG-08.5), by StorageProblem. */
  storageProblems: {
    full: "Browser storage is full, so DBTableSketch cannot save here. Free some space (delete diagrams you no longer need, or clear other sites' data), or use Save as to save it to a file.",
    blocked:
      "This browser does not let DBTableSketch store anything (private windows and some privacy settings block it). Allow site data for this page, or use Save as to save it to a file and open the file next time.",
    not_found:
      "This diagram is not saved in this browser any more. It may have been deleted in another tab.",
    conflict: "This diagram was changed in another tab or browser.",
    exists: "A diagram with this id is already saved on the server.",
    locked: diagramLockMessages.diagramIsLocked,
    offline:
      "Could not reach the server, so the diagram is not saved. Your changes are kept in this tab; try again when the connection is back.",
    failed: "Browser storage did not work this time. Try again, or use Save as.",
  },
  /** Server mode's words for the storage problems that would name the browser (DM-03). */
  serverStorageProblems: {
    not_found: "This diagram is not on this server any more. It may have been deleted.",
    failed: "The server did not save the diagram this time. Try again.",
  },
  linkedFileProblems: {
    permission_denied:
      "The browser was not allowed to change the file. Save again and allow it, or use Save as.",
    file_missing: "The file was moved or deleted. Use Save as to save it again.",
    write_failed: "The file could not be written. Use Save as to save it somewhere else.",
  },
  fileOpening: {
    notOpenable: (fileName: string) =>
      `${fileName} is not a file DBTableSketch opens. Open a .dbts.json, .sql, .dbml or schema.rb file, or a PNG, SVG or HTML file that holds a diagram.`,
    notRecognized: (fileName: string) =>
      `Nothing in ${fileName} was recognized. Open a .dbts.json diagram, SQL with CREATE TABLE statements, DBML or a Rails schema.rb.`,
    openedWithWarnings: (diagramName: string, warningCount: number) =>
      `Opened ${diagramName} with ${warningCount} ${warningCount === 1 ? "warning" : "warnings"}`,
    moreWarnings: (count: number) => `and ${count} more`,
    couldNotOpen: "The file could not be opened",
    dropToOpen: "Drop the file to open it",
  },
  saving: {
    savedInBrowser: "Saved in this browser",
    /** Server mode (DM-03.1): the server is the only save place, so the toast names none. */
    saved: "Saved",
    savedToFile: (fileName: string) => `Saved to ${fileName}`,
    downloaded: (fileName: string) => `Downloaded ${fileName}`,
    downloadedWithoutBrowserCopy: (fileName: string) =>
      `Downloaded ${fileName}, but this browser did not keep a copy`,
    readOnly:
      "This diagram is open read-only: it was saved by a newer version of DBTableSketch. Update the app to edit or save it.",
    /** Server mode (RT-04.4), where a version cannot be tagged for it. */
    signedOut: "You have been signed out.",
    appUpdated: "DBTableSketch was updated. Reload the page first.",
    notSaved: "The diagram was not saved",
    saveAsInstead: "Save as...",
    fileNotWritten: (fileName: string) => `Saved in this browser, but ${fileName} was not written`,
    sampleNotSaved:
      "The sample diagram is not saved. Open a diagram file to edit and save your own work.",
    unlinked: (fileName: string) =>
      `${fileName} is no longer saved to. The file stays on this device.`,
  },
  saveAs: {
    title: "Save as",
    description: "Choose a name and where this diagram is kept.",
    fileName: "File name",
    format: "Format",
    formatDiagram: "DBTableSketch diagram (.dbts.json)",
    where: "Where",
    places: {
      device: "This device",
      browser: "Browser",
      download: "Download",
    },
    placeHints: {
      device: "You pick a folder next; Save writes the file there each time",
      browser: "Kept in this browser's storage",
      download: "Kept in this browser and downloaded as a file",
    },
    cancel: "Cancel",
    save: "Save",
  },
  saveStatus: {
    neverSaved: "not saved yet",
    saving: "saving...",
    unsaved: "unsaved changes",
    /** Live on a server without a network (RT-04.5). */
    offline: (count: number) =>
      `Offline. ${count === 1 ? "1 change is" : `${count} changes are`} waiting.`,
    /** Live on a server, with code that is only here (RT-06.2). */
    codeWaits: (hasErrors: boolean) =>
      hasErrors
        ? "Fix the errors in the code to save it."
        : "Your code is not saved. Change it to send it again.",
    /** A failed server save (SV-06.11); the reason is the status's hint. */
    notSaved: "not saved",
    inBrowser: "in this browser",
    inBrowserAndDownloaded: "in this browser and downloaded",
    onThisDevice: "on this device",
    onServer: "on this server",
    /** The linked file has changes that are not here; a click merges them (PG-19.7). */
    changedElsewhere: "The file changed elsewhere.",
    /** The same for what another tab saved in this browser (PG-19.6). */
    changedInOtherTab: "Another tab changed this diagram.",
    clickToMerge: "Merge the changes and save",
    clickToSave: "Save now",
    clickToAllowFile: "click to let the browser save to the file",
  },
  editorStates: {
    loading: "Opening the diagram...",
    notFoundTitle: "This diagram is not in this browser",
    notFoundText:
      "It may have been deleted, saved in another browser, or opened from a file and never saved here. Open the file again to keep working on it.",
    notFoundOnServerTitle: "This diagram is not on this server",
    notFoundOnServerText:
      "It may have been deleted, you may no longer have access to it, or the link may be wrong.",
    failedTitle: "The diagram could not be opened",
    backToList: "Back to your diagrams",
  },
  recovery: {
    label: "Recovered changes",
    found: (when: string) =>
      `Changes to this diagram from ${when} were never saved (the tab was closed or the browser stopped).`,
    foundWithoutSave:
      "Changes to this diagram were never saved here (the tab was closed or the browser stopped).",
    restore: "Restore changes",
    discard: "Discard",
    restored: "The changes are back. Save to keep them.",
  },
  coreCrash: {
    restored:
      "The editor stopped and restarted. Your work is restored, but the undo history was lost.",
    requestStopped: "The editor stopped before it finished this.",
    nothingToReopen:
      "The editor stopped and the diagram could not be opened again. Reload the page.",
    stoppedTooOften:
      "The editor keeps stopping. Reload the page; unsaved changes come back from the recovery draft.",
  },
  tabLock: {
    label: "Open in another tab",
    message: "This diagram is open in another tab, so it is read-only here.",
    editHere: "Edit here",
    editingHere: "You are editing here now. The other tab is read-only.",
  },
  newerFile: {
    label: "File from a newer version",
    fallback:
      "This diagram was saved by a newer version of DBTableSketch. It is open read-only: update DBTableSketch to edit it.",
  },
  diagramSettings: {
    title: "Diagram settings",
    nameLabel: "Name",
    diagramNeedsName: "A diagram needs a name.",
    settingsNotRead: "The diagram settings could not be read",
    settingsLabel: "Change diagram settings",
    apply: "Apply",
    cancel: "Cancel",
    sampleNotEditable:
      "The sample diagram's settings cannot be changed. Open your own diagram file.",
    renameFailed: "The diagram was not renamed",
    autosave: "Autosave",
    autosaveHint:
      "Saves to the server about a second after you stop editing. The setting is saved with the diagram.",
    autosaveIntervalLabel: "Save at least every",
    autosaveIntervals: {
      20: "20 seconds",
      60: "1 minute",
      300: "5 minutes",
    } as Record<number, string>,
    settingsIntro:
      "These settings are part of the diagram: they are saved with it and apply to everyone who opens it.",
    nameHint: "Used for file names.",
    descriptionLabel: "Description",
    defaultTableColor: "Default table color",
    defaultTableColorHint: "New tables take this color. Auto gives each new table the next color.",
    autoTableColor: "Auto",
    defaultColumnType: "Default column type",
    defaultColumnTypeHint: "New columns and a new table's id column take this type.",
    defaultColumnTypeParams: "Params",
    defaultColumnTypeParamsLabel: "Default column type params",
    typeTakesNoParams: (typeName: string) => `${typeName} takes no params.`,
    typeTakesAtMostParams: (typeName: string, count: number) =>
      `${typeName} takes at most ${count} ${count === 1 ? "param" : "params"}.`,
    lengthMustBeWholeNumber: "The length must be a whole number of 1 or more.",
    precisionMustBeWholeNumber: "The precision must be a whole number of 1 or more.",
    scaleMustFitPrecision: "The scale must be a whole number from 0 up to the precision.",
    commentsCollapsed: "Table comments collapsed",
    commentsCollapsedHint: "The diagram opens with comments hidden, for everyone who opens it.",
    settingsChanged: "Diagram settings changed",
  },
  makeCopy: {
    copyName: (diagramName: string) => `Copy of ${diagramName}`,
    made: "Copy made and saved in this browser",
    madeOnServer: "Copy made and saved",
    madeIn: (placeName: string) => `Copy made and saved in ${placeName}`,
    notMade: "The copy was not made",
    sampleNotCopied: "The sample diagram cannot be copied. Open your own diagram file.",
  },
  leaveDialog: {
    title: "Save changes before leaving?",
    description: (diagramName: string) =>
      `Your changes to "${diagramName}" are not saved in this browser or in a file.`,
    descriptionOnServer: (diagramName: string) =>
      `Your changes to "${diagramName}" are not saved on this server.`,
    cancel: "Cancel",
    dontSave: "Don't save",
    save: "Save",
  },
  savedDiagramsDialog: {
    title: "Open from this browser",
    description: "Diagrams saved in this browser, the most recently saved first.",
    empty: "No diagrams are saved in this browser yet.",
    titleOnServer: "Open from this server",
    descriptionOnServer: "Diagrams saved on this server, the most recently saved first.",
    emptyOnServer: "No diagrams are saved on this server yet.",
    isOpenNow: "(open)",
    cancel: "Cancel",
  },
  openChoice: {
    title: "Open in this window?",
    description: (diagramName: string) =>
      `"${diagramName}" has unsaved changes. Open the other diagram in a new window, or save or discard the changes first.`,
    cancel: "Cancel",
    discard: "Don't save",
    newWindow: "New window",
    saveAndOpen: "Save and open",
    newWindowLater: "Opening a file in a new window comes with the editor.",
  },
  firstVisit: {
    title: "Where should new diagrams be saved?",
    description: "You can change this any time in Preferences.",
    places: {
      device: "This device",
      browser: "Browser",
    },
    placeHints: {
      device: "A folder on this computer; Save writes the file there",
      browser: "This browser's storage",
    },
    dontAskAgain: "Don't ask again",
    decideLater: "Decide later",
    saveChoice: "Save choice",
  },
  preferences: {
    open: "Preferences",
    title: "Preferences",
    description: "Saved in this browser.",
    savingHeading: "Saving",
    newDiagramPlace: "New diagrams are saved",
    newDiagramPlaces: {
      device: "On this device",
      browser: "In this browser",
      later: "Decide each time",
    },
    askOnFirstVisit: "Ask where new diagrams are saved when the app opens",
    autosave: "Autosave diagrams in the browser or a linked file",
    viewHeading: "View",
    optimizedView: "Optimized view",
    optimizedViewHelp: "Hides table rows when zoomed out, so very large diagrams stay fast.",
    codeEditorSide: "Code editor in Split",
    codeEditorSides: { left: "Left", right: "Right" },
    done: "Done",
  },
  /** A server save answered 409 `revision_conflict` (SV-06.10); autosave waits for a choice. */
  revisionConflict: {
    title: "Saved somewhere else",
    /** Under `storageProblems.conflict`, which the dialog says first. */
    choices:
      "Reload opens the saved version and drops this tab's changes. Save as a copy keeps this tab's version as a new diagram.",
    reload: "Reload",
    saveAsCopy: "Save as a copy",
    reloaded: "Reloaded the saved version",
    copySaved: "Saved this tab's version as a copy",
  },
  fileChanged: {
    title: "The file changed on disk",
    description: (fileName: string) =>
      `${fileName} was changed outside DBTableSketch since it was last opened or saved here. Saving now would replace those changes.`,
    cancel: "Cancel",
    openFileVersion: "Open the file's version",
    overwrite: "Overwrite",
    opened: (fileName: string) => `Opened the version of ${fileName} on disk`,
    noticeTitle: (fileName: string) => `${fileName} changed on disk`,
    autosaveLeftIt:
      "Autosave does not write over it. Your changes are saved in this browser only, until you decide which version to keep.",
    openedBrowserCopy: "You see the copy in this browser, without the changes in the file.",
    decide: "Decide...",
    /** On the notice, where the file's changes can be put together with those here. */
    merge: "Merge",
    saveAsCopy: "Save as a copy",
    /** Why the changes of the file cannot be merged with those here (PG-19.8). */
    refusals: {
      other_diagram: "The file now holds another diagram, so the changes cannot be merged.",
      newer_format:
        "The file was saved by a newer version of the app, so the changes cannot be merged.",
      unreadable: "The file cannot be read as a diagram, so the changes cannot be merged.",
      other_is_locked:
        "The diagram in the file is locked, so it cannot be overwritten. Save as a copy keeps your version beside it.",
      my_code_has_errors:
        "Your code has errors, so the file's changes cannot be merged into it. Cancel, fix the errors in Code mode and save again.",
      other_code_has_errors:
        "The code in the file has errors, so it cannot be merged with your changes. Cancel, fix the errors where the file was written and save again.",
    },
    /** After a merge (PG-19.2). Compare counts no name, settings, places or looks. */
    merged: (count: number, fileName: string) =>
      count === 0
        ? `Merged the name, settings, places or looks from ${fileName}.`
        : `Merged ${count} ${count === 1 ? "change" : "changes"} from ${fileName}.`,
    /** When both sides changed the code; mine stays (PG-19.9). */
    otherTextLeftOut: (fileName: string) =>
      `Your code stays. Comments added only in the code of ${fileName} were not taken over.`,
    notMerged: "The changes could not be merged",
    /** The older side of View. */
    beforeMerge: "Your diagram before the merge",
    /** The merge as an undo step (PG-19.5). */
    mergeStep: (fileName: string) => `Merge changes from ${fileName}`,
    viewMerged: "View",
  },
  /** Another tab saved this diagram in the browser since this tab read it (PG-19.6). */
  changedInOtherTab: {
    /** In a sentence, as "Merged 2 changes from the other tab." */
    name: "the other tab",
    title: "Another tab saved this diagram",
    description:
      "This diagram was changed and saved in another tab since it was last opened or saved here. Saving now would replace those changes.",
    openItsVersion: "Open the other tab's version",
    opened: "Opened the version that the other tab saved",
    refusals: {
      other_diagram: "The other tab saved another diagram, so the changes cannot be merged.",
      newer_format:
        "The other tab runs a newer version of the app, so the changes cannot be merged. Make a copy keeps your version beside it.",
      unreadable: "What the other tab saved cannot be read, so the changes cannot be merged.",
      other_is_locked:
        "The other tab locked the diagram, so it cannot be overwritten. Save as a copy keeps your version beside it.",
      my_code_has_errors:
        "Your code has errors, so the other tab's changes cannot be merged into it. Cancel, fix the errors in Code mode and save again.",
      other_code_has_errors:
        "The code that the other tab saved has errors, so it cannot be merged with your changes. Cancel, fix the errors in that tab and save again.",
    },
  },
  linkedFile: {
    label: (path: string) => `Linked file: ${path}`,
    inFolder: (fileName: string, folderName: string) =>
      `Save writes ${fileName} in the folder ${folderName} on this computer. Browsers do not show the folder's full path.`,
    fileOnly: (fileName: string) =>
      `Save writes ${fileName} on this computer. Browsers do not show where an opened file is; Save as > This device puts it in a folder you choose.`,
  },
  replaceFile: {
    title: (fileName: string) => `Replace ${fileName}?`,
    description: (folderName: string) =>
      `A file with this name is already in ${folderName}. Replacing it writes this diagram over it.`,
    cancel: "Cancel",
    replace: "Replace",
  },
  makeCopyDialog: {
    title: "Make a copy",
    description: (diagramName: string) => `Copy the tables, groups and notes of "${diagramName}".`,
    newDiagram: "A new diagram",
    newDiagramHint: (diagramName: string) => `Named Copy of ${diagramName}`,
    existingDiagram: "Add to a saved diagram",
    existingDiagramHint: "Its tables stay; these are added",
    diagram: "Diagram",
    conflicts: "When a table name is already used",
    keepBoth: "Keep both",
    keepBothDetail: "Copied tables get a new name",
    override: "Override existing",
    overrideDetail: "Existing tables are replaced",
    cancel: "Cancel",
    makeCopy: "Make a copy",
    addedTo: (diagramName: string) => `Added to ${diagramName}`,
  },
  listProblemTitle: "Your saved diagrams cannot be shown",
  renameFailed: "The diagram was not renamed.",
  deleteFailed: "The diagram was not deleted.",

  // Editor
  menuBar: "Menu",
  menus: {
    file: "File",
    edit: "Edit",
    view: "View",
    help: "Help",
    newDiagram: "New diagram",
    open: "Open",
    openFromDevice: "This device...",
    openFromBrowser: "Browser...",
    /** File > Open's diagram list in server mode (PG-09.10, D2 of the server-saving plan). */
    openFromServer: "This server...",
    linkedFile: (fileName: string) => `Linked to ${fileName}`,
    unlinkFile: "Unlink file",
    autosave: "Autosave",
    import: "Import",
    export: "Export",
    exportWithLastFormat: "Export...",
    save: "Save",
    saveAs: "Save as...",
    makeCopy: "Make a copy",
    versionHistory: "Version history",
    diagramSettings: "Diagram settings",
    preferences: "Preferences...",
    close: "Close",
    undo: "Undo",
    redo: "Redo",
    cut: "Cut",
    copy: "Copy",
    paste: "Paste",
    duplicate: "Duplicate",
    selectAll: "Select all",
    group: "Group",
    search: "Search tables and columns",
    /** AI-10.1; the dialog has the same name. */
    takeToAi: "Take to your AI",
    delete: "Delete",
    snapToGrid: "Snap to grid",
    useDotGrid: "Use a dot grid",
    useLineGrid: "Use a line grid",
    grid: "Grid",
    gridLines: "Lines",
    gridDots: "Dots",
    turnSnapOn: "Turn on snap to grid",
    turnSnapOff: "Turn off snap to grid",
    showMinimap: "Show the minimap",
    showComments: "Show comments",
    hideComments: "Hide comments",
    hideMinimap: "Hide the minimap",
    addTable: "Add table",
    addColumn: "Add column",
    addIndex: "Add index",
    addNote: "Add note",
    fullscreen: "Fullscreen",
    memoryPanel: "Memory and performance",
    theme: "Theme",
    keyboardShortcuts: "Keyboard shortcuts",
    docs: "Documentation",
    tour: "Take the tour",
    about: "About DBTableSketch",
  },
  /** File > Switch diagram (NV-08.1). */
  switchDiagram: {
    title: "Switch diagram",
    allDiagrams: "All diagrams",
    noOthers: "No other diagrams yet",
    couldNotRead: "Your diagrams could not be read. Try again later.",
  },
  themeChoices: { system: "System", light: "Light", dark: "Dark" },
  takeToAiNotLoaded: "Take to your AI could not be loaded.",
  notBuiltYet: "Not built yet: this is a design preview of the editor.",
  viewSwitch: "Editor view",
  views: { canvas: "Canvas", code: "Code", split: "Split" },
  toggleLeftPanel: "Toggle the left panel",
  toggleRightPanel: "Toggle the right panel",
  rightPanelTabs: "Right panel",
  closeRightPanel: "Close the right panel",
  historyTab: "History",
  leftPanelTabs: "Left panel",
  tablesTab: "Tables",
  inspectorTab: "Inspector",
  resizeLeftPanel: "Resize the left panel",
  searchTables: "Search tables",
  noTablesMatch: "No table or column matches",
  locateTable: (tableName: string) => `Locate ${tableName} on the canvas`,
  noTableSelected: "Select a table on the canvas or in the Tables list to edit it here.",
  tableName: "Name",
  tableSettings: "Table settings",
  tableColor: "Color",
  tableColors: {
    blue: "Blue",
    sky: "Sky",
    cyan: "Cyan",
    teal: "Teal",
    green: "Green",
    lime: "Lime",
    amber: "Amber",
    orange: "Orange",
    rose: "Rose",
    pink: "Pink",
    violet: "Violet",
    slate: "Slate",
  },
  tableComment: "Comment",
  columnKey: "Key",
  columnName: "name",
  columnType: "type",
  columnNameOf: (columnName: string) => `Name of column ${columnName}`,
  columnTypeOf: (columnName: string) => `Type of column ${columnName}`,
  columnNullableOf: (columnName: string) => `${columnName} can be null`,
  unique: "unique",
  columns: "Columns",
  indexes: "Indexes",
  noIndexes: "No indexes",
  addColumn: "Add column",
  primaryKey: "primary key",
  foreignKey: "foreign key",
  nullable: "nullable",
  hasComment: "has a comment",
  canvasTools: "Canvas tools",
  addTable: "Table",
  addNote: "Note",
  addGroup: "Group",
  selectTool: "Select",
  panTool: "Pan",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetZoom: "Reset zoom to 100%",
  fitToView: "Fit to view",
  canvasLabel: "Diagram canvas",
  tableNodeLabel: (tableName: string, columnCount: number, relationshipCount: number) =>
    `Table ${tableName}, ${columnCount} ${columnCount === 1 ? "column" : "columns"}, ${relationshipCount} ${relationshipCount === 1 ? "relationship" : "relationships"}`,
  issues: "Issues",
  warningSeverity: "Warning",
  errorSeverity: "Error",
  issueCount: (count: number) => `${count} ${count === 1 ? "issue" : "issues"}`,
  showOnCanvas: "Show on canvas",
  showTableOnCanvas: (tableName: string) => `Show on canvas: ${tableName}`,
  // The Issues panel's one-click fixes and their undo labels, as the design preview words them
  // (EX-12.5).
  issueFixes: {
    addPrimaryKey: "Add an id primary key",
    linkTo: (columnLabel: string) => `Link to ${columnLabel}`,
    addIndex: "Add an index",
    makeUnique: "Make it unique",
    primaryKeyAdded: (columnName: string, tableName: string) =>
      `Primary key ${columnName} added to ${tableName}`,
  },
  statusTables: (count: number) => `${count} tables`,
  statusColumns: (count: number) => `${count} columns`,
  statusRelationships: (count: number) => `${count} relationships`,
  statusWarnings: (count: number) => `${count} ${count === 1 ? "warning" : "warnings"}`,

  // Editing in the Tables list
  openTableHint: "open to edit its columns",
  editTable: (tableName: string) => `Edit table ${tableName}`,
  renameTable: (tableName: string) => `Rename ${tableName}`,
  tableMoreOf: (tableName: string) => `More actions for ${tableName}`,
  moveToGroup: "Move to group",
  noGroup: "No group",
  deleteTable: "Delete table",
  columnsOf: (tableName: string) => `Columns of ${tableName}`,
  ungroupedTables: "Tables without a group",
  keyType: "Key type",
  keyTypes: { primary: "Primary key", unique: "Unique", index: "Index", none: "No key" },
  columnKeyTypeOf: (columnName: string, keyTypeLabel: string) =>
    `Key type of ${columnName}: ${keyTypeLabel}`,
  columnMoreOf: (columnName: string) => `More actions for column ${columnName}`,
  nullableToggleHint: "Nullable: the column can be empty (shown as ? on the canvas)",
  linkTo: "Link to",
  unlinkFrom: (columnLabel: string) => `Remove the link to ${columnLabel}`,
  suggestLink: (columnLabel: string) => `Link to ${columnLabel}?`,
  moveColumnUp: "Move up",
  moveColumnDown: "Move down",
  columnMovedTo: (columnName: string, tableName: string, position: number, columnCount: number) =>
    `${columnName} moved to position ${position} of ${columnCount} in ${tableName}`,
  columnGripOf: (columnName: string) =>
    `Reorder ${columnName}: drag, or press Alt and an arrow key`,
  addColumnBelow: "Add a column below",
  deleteColumn: "Delete column",
  addIndex: "Add index",
  addCheck: "Add check",
  indexColumns: (columnNames: string) => `(${columnNames})`,
  noIndexColumns: "pick columns",
  indexColumnsPicker: "Columns in this index, in order",
  indexColumnsButton: (columnNames: string) => `(${columnNames}), pick the index columns`,
  deleteIndex: "Delete index",
  tableGroup: "Group",
  editColumnsInList: "Edit columns and indexes in the Tables list",

  // Canvas
  canvasControls: "Canvas controls",
  orHoldSpace: "or hold Space",
  moreCanvasOptions: "More canvas options",
  minimap: "Minimap",
  showComments: "Show comments on the canvas",
  addComment: "Add comment",
  editComment: "Edit comment",
  commentOf: (columnName: string) => `Comment on ${columnName}`,
  columnTypes: "Column types",
  columnTypeGroups: {
    numbers: "Numbers",
    text: "Text",
    dateAndTime: "Date and time",
    other: "Other",
  },
  customColumnType: (typeText: string) =>
    `No PostgreSQL type matches. Enter keeps ${typeText || "it"} as a custom type.`,
  editCommentOf: (columnName: string) => `Edit the comment on ${columnName}`,
  showCommentFields: "Show a comment field under every column",
  addCommentPlaceholder: "Add a comment",
  commentHint: "Enter to save, Escape to cancel; empty removes it",
  deleteRelationship: "Delete",
  relationshipPopupLabel: (leftColumn: string, rightColumn: string) =>
    `Relationship between ${leftColumn} and ${rightColumn}`,
  relationshipKind: "Relationship kind",
  closeRelationshipPopup: "Close the relationship details",
  options: "Options",
  allOptions: "Show all options: ends, on delete and on update, swap and delete",
  fewerOptions: "Show only the kind",
  cardinalityOneToOne: (leftTable: string, rightTable: string) =>
    `Each ${leftTable} row matches at most one ${rightTable} row.`,
  cardinalityManyToOne: (manyTable: string, oneTable: string) =>
    `Many ${manyTable} rows can point at the same ${oneTable} row.`,
  optionalEnd: "optional",
  requiredEnd: "required",
  optionalEndHint: "Optional: rows on this side may have no match on the other side",
  onDelete: "On delete",
  onUpdate: "On update",
  referentialDefault: "default",
  lineColor: "Line color",
  defaultLineColor: "Default",
  referentialActions: {
    cascade: "cascade",
    restrict: "restrict",
    set_null: "set null",
    set_default: "set default",
    no_action: "no action",
  },
  swapEnds: "Swap ends",
  swapEndsHint: "Move the foreign key to the other table",
  editLinkTo: (columnLabel: string) => `Edit link to ${columnLabel}`,
  editLinkPrefix: "Edit link: ",
  linksOf: (columnName: string) => `Links of ${columnName}`,
  showLinkDetails: (linkCount: number) =>
    `${linkCount} ${linkCount === 1 ? "link" : "links"}, show relationship details`,
  onDeleteShort: "delete: ",
  onUpdateShort: "update: ",
  moveRelationshipLine: "Drag to bend the line any way, double-click to reset it",
  resetRelationshipLine: "Reset line",
  alreadyLinked: "Those columns are already linked.",
  selectTableToGroup: "Select a table first, then make a group from it.",
  /** Undo labels in the design preview's words. */
  noteAddedLabel: "Note added",
  groupAddedLabel: (groupName: string) => `${groupName} added`,
  /** Group and note undo labels on the real canvas, in the design preview's words (SE-04.3). */
  groupAndNoteLabels: {
    groupRenamed: (groupName: string, newName: string) =>
      `Group ${groupName} renamed to ${newName}`,
    groupColor: (groupName: string, colorName: string) =>
      `Group ${groupName} color changed to ${colorName}`,
    groupMoved: "Group moved",
    groupDeleted: (groupName: string) => `Group ${groupName} removed, its tables kept`,
    groupPlaced: (groupName: string, place: number, groupCount: number) =>
      `Group ${groupName} moved to place ${place} of ${groupCount}`,
    tableToGroup: (tableName: string) => `Table ${tableName} moved to another group`,
    tablesToGroup: (tableCount: number, groupName: string) =>
      `${tableCount} tables moved to group ${groupName}`,
    tablesOutOfGroups: (tableCount: number) => `${tableCount} tables taken out of their groups`,
    noteEdited: "Note edited",
    noteMoved: "Note moved",
    noteResized: "Note resized",
    noteColor: "Note color changed",
    noteFontSize: "Note font size changed",
    noteDeleted: "Note deleted",
  },
  selectTableFirst: "Select a table first.",
  groupHint: "Make a group from the selected table",
  groupLabel: (groupName: string, tableCount: number) =>
    `Group ${groupName}, ${tableCount} ${tableCount === 1 ? "table" : "tables"}`,
  groupName: "Group name",
  noteLabel: (noteText: string) => `Note: ${noteText}`,
  noteText: "Note text",
  noteTools: "Note",
  noteToolbarToggle: "Note color, text size and delete",
  noteColor: "Note color",
  noteColors: {
    yellow: "Yellow",
    orange: "Orange",
    pink: "Pink",
    purple: "Purple",
    blue: "Blue",
    teal: "Teal",
    green: "Green",
    gray: "Gray",
  },
  noteFontSize: "Text size",
  noteFontSizes: {
    small: "small",
    medium: "medium",
    large: "large",
    extraLarge: "extra large",
  },
  deleteNote: "Delete note",
  noIssues: "No issues. Nice and tidy.",
  groupTools: "Group",
  groupToolbarToggle: "Group color, rename and delete",
  groupColor: "Group color",
  renameGroup: "Rename group",
  deleteGroup: "Delete group",
  groupSettings: "Group settings",
  groupTables: (tableCount: number) => `Tables (${tableCount})`,
  noGroupTables: "No tables in this group.",
  selectedTablesSettings: "Selected tables",
  tablesSelected: (tableCount: number) => `${tableCount} tables selected`,
  severalGroups: "Several groups",
  deleteTables: (tableCount: number) => `Delete ${tableCount} tables`,
  reverseRelationshipFlow: (fromColumn: string, toColumn: string) =>
    `The line flows from ${fromColumn} to ${toColumn}. Click to reverse it.`,
  resizeTableWidth: "Drag to change the width, double-click to fit the content",
  locateGroup: (groupName: string) => `Locate group ${groupName} on the canvas`,
  reorderGroupHint: "Drag to reorder the groups; Alt+arrow keys on the group do the same",
  resetAllPositions: "Reset all positions",
  resetAllPositionsCancel: "Cancel",
  resetAllPositionsTitle: "Are you sure you want to reset all positions?",
  resetAllPositionsDescription:
    "Every table moves to a tidy layout by its relationships, groups stay together, notes move beside the tables they were near, and every line goes back to its automatic route. Undo puts them back.",
  enumTypeGroup: "Enums",
  enumNoValues: "no values yet",
  enumTypeName: "Type",
  enumTypeNameOf: (columnName: string) => `Enum type name of ${columnName}`,
  enumNameTaken: (enumName: string) => `Another enum is named ${enumName}. The old name is kept.`,
  enumSharedBy: (columnCount: number) => `shared by ${columnCount} columns`,
  enumValuesOf: (columnName: string) => `Values of ${columnName}`,
  enumValueHint: "Drag to reorder, or Alt+Left and Alt+Right",
  removeEnumValue: (value: string) => `Remove value ${value}`,
  enumValuePlaceholder: "type a value, Enter adds",
  addEnumValueTo: (columnName: string) => `Add a value to ${columnName}`,
  enumValueRepeated: (value: string) => `${value} is already in the list.`,
  dialectSwitch: (dialectName: string) => `Dialect: ${dialectName}. Change the dialect`,
  dialectChanged: (dialectName: string) => `Dialect changed to ${dialectName}`,
  /** A column a dialect switch could not convert exactly (DB-14.2). */
  columnWithoutExactMatch: (
    columnLabel: string,
    oldType: string,
    newType: string,
    dialectName: string,
  ) =>
    oldType === newType
      ? `${columnLabel} keeps ${oldType}, which has no exact match in ${dialectName}`
      : `${columnLabel} changed from ${oldType} to ${newType}, the nearest ${dialectName} type`,
  enumValuesTooltip: (typeName: string, values: string[]) =>
    values.length > 0 ? `${typeName}: ${values.join(", ")}` : `${typeName}: no values yet`,
  collapseAllGroups: "Collapse all groups",
  expandAllGroups: "Expand all groups",
  collapseAllTables: "Collapse all tables",
  expandAllTables: "Expand all tables, showing their columns",
  columnsOfTable: (tableName: string) => `Columns of ${tableName}`,
  primaryKeyColumn: "Primary key",
  foreignKeyColumn: "Foreign key",
  columnAttributes: {
    open: "Attributes",
    toggleOf: (columnName: string) => `Attributes of column ${columnName}`,
    summary: (summary: string) => `Attributes: ${summary}`,
    of: (columnName: string) => `Attributes of ${columnName}`,
    defaultValue: "Default",
    noDefault: "none",
    autoIncrement: "Auto increment",
    identity: "Identity (auto increment)",
    unsigned: "Unsigned",
    close: "Close the attributes",
    autoIncrementBadge: "Auto increment",
    defaultBadge: (defaultValue: string) => `Default ${defaultValue}`,
    checkBadge: (expressions: readonly string[]) => `Check ${expressions.join(", ")}`,
  },
  arrange: {
    title: "Arrange",
    align: {
      left: "Align left edges",
      center: "Align centers",
      right: "Align right edges",
      top: "Align tops",
      middle: "Align middles",
      bottom: "Align bottoms",
    },
    distribute: {
      horizontal: "Equal gaps across",
      vertical: "Equal gaps down",
    },
    distributeNeedsThree: "Select three or more tables to spread them evenly",
    alignedLabel: (count: number) => `${count} tables aligned`,
    distributedLabel: (count: number) => `${count} tables spread evenly`,
  },
  contextMenu: {
    rename: "Rename",
    color: "Color",
    moveToGroup: "Move to group",
    newGroup: "New group",
    collapse: "Collapse",
    expand: "Expand",
    showInList: "Show in the Tables list",
    zoomTo: "Zoom to it",
    copy: "Copy",
    copyTables: "Copy its tables",
    duplicate: "Duplicate",
    delete: "Delete",
    groupThem: "Group them",
    editNote: "Write in it",
    reverseFlow: "Reverse the flow",
    addTableHere: "Add a table here",
    addNoteHere: "Add a note here",
    paste: "Paste",
    selectAll: "Select every table",
    lock: "Lock in place",
    unlock: "Unlock",
    lockGroup: "Lock its tables",
    unlockGroup: "Unlock its tables",
    focus: "Focus on it",
    stopFocus: "Stop focusing",
  },
  duplicateTable: "Duplicate table",
  lockedInPlace: "Locked in place",
  canvasTips: {
    title: "Start your diagram",
    dismiss: "Hide these tips",
    shortcuts: "Keyboard shortcuts",
    tips: [
      "Press T, or right-click the canvas, to add a table.",
      "Drag from a column's dot to another column to link them.",
      "Shift-click or Shift-drag to select several tables.",
      "Press Ctrl/Cmd+K to find any table, column or action.",
    ],
  },
  commandPalette: {
    title: "Command palette",
    description:
      "Search actions, tables, columns, diagrams and the user docs. Enter runs, goes there or opens the page in a new tab.",
    search: "Search actions, tables and columns",
    placeholder: "Type a command, a table or a column...",
    results: "Results",
    noResults: "Nothing matches.",
    groups: {
      actions: "Actions",
      tables: "Tables",
      columns: "Columns",
      diagrams: "Diagrams",
      help: "Help",
    },
    /** A place in the user docs: the page, or a heading on it. */
    docsPlace: (title: string, heading: string | null) =>
      heading === null ? title : `${title} › ${heading}`,
    /** The same for a screen reader, with the text that was found. */
    docsPlaceSpoken: (title: string, heading: string | null, excerpt: string) =>
      [title, heading, excerpt].filter(Boolean).join(", "),
    actions: {
      present: "Present",
      focus: "Focus on the selection",
      stopFocus: "Stop focusing",
      columnsAll: "Show every column",
      columnsKeys: "Show key columns only",
      columnsNames: "Show table names only",
      labelsNone: "Hide line labels",
      labelsKind: "Label lines with their kind",
      labelsName: "Label lines with their constraint name",
    },
  },
  columnTemplates: {
    title: "Templates",
    menuOf: (tableName: string) => `Templates for ${tableName}`,
    names: { id: "Id primary key", timestamps: "Timestamps", softDelete: "Soft delete" },
    details: {
      id: "id (uuid, or a number that counts up)",
      timestamps: "created_at, updated_at with now()",
      softDelete: "deleted_at, empty until deleted",
    },
    alreadyThere: "The table has these columns already.",
  },
  zoomMenu: { title: "Zoom level: click for zoom steps" },
  focusMode: "Focus on the selection",
  columnDisplay: {
    title: "Columns",
    all: "Every column",
    keys: "Keys only",
    names: "Table names only",
  },
  lineLabels: {
    title: "Line labels",
    none: "No labels",
    kind: "Kind (1:1, N:1)",
    name: "Constraint name",
  },
  tableIssueBadge: (count: number) =>
    `${count} ${count === 1 ? "issue" : "issues"}: click to open the Issues panel`,
  lockedTableHint: "Locked: it stays in place. Click to unlock",
  zoomToSelection: "Zoom to selection",
  lineHoverLabel: (fromColumn: string, toColumn: string, kind: string) =>
    `${fromColumn} → ${toColumn} (${kind})`,
  collapseTable: "Collapse the table to its header",
  expandTable: "Expand the table",
  collapsedOnCanvas: "Collapsed on the canvas",
  collapseAllCanvasTables: "Collapse every table",
  expandAllCanvasTables: "Expand every table",
  selectSomethingToZoom: "Select tables, a group, a note or a line to zoom to it.",
  aboutDialog: {
    title: "About DBTableSketch",
    description: "A free, open source ER diagram tool and database schema designer.",
    version: "Version",
    channel: "Channel",
    license: "License",
    licenseName: "Apache-2.0",
    links: "Links",
    website: "Website",
    changelog: "What's new",
    docs: "Documentation",
    bugReport: "Report a problem",
    questions: "Ask a question",
    support: "Donate",
    supportText: "Every feature is free. A donation helps to keep it going.",
  },
  clipboard: {
    copied: (count: number) => `Copied ${count} ${count === 1 ? "item" : "items"}`,
    pasted: (count: number) => `Pasted ${count} ${count === 1 ? "item" : "items"}`,
    duplicated: (count: number) => `Duplicated ${count} ${count === 1 ? "item" : "items"}`,
    empty: "Nothing copied yet. Select tables or a note and press Ctrl/Cmd+C.",
  },
  undoFeedback: {
    undone: (label: string) => `Undone: ${label}`,
    redone: (label: string) => `Redone: ${label}`,
    undo: "Undo",
    redo: "Redo",
    /** Who changed something, when no name is known. */
    someone: "someone",
    /** Why a step stays, when somebody else changed what it did (RT-05.2, RT-05.3, RT-05.5). */
    nothingLeft: (kind: "undo" | "redo", person: string) =>
      `Nothing to ${kind}: ${person} has changed this since.`,
    addedObjectStays: (person: string, objectKind: string) =>
      `${person} has changed this ${objectKind} since. Delete it if you do not want it.`,
    wholeStepStays: (kind: "undo" | "redo", person: string) =>
      `Cannot ${kind} this step: ${person} has changed part of it since.`,
    restoreStays: (kind: "undo" | "redo", person: string) =>
      `Cannot ${kind} the restore: ${person} has changed the diagram since.`,
    versionBefore: (versionName: string) =>
      `The diagram before it is the version "${versionName}".`,
    relationshipsStayAway: (count: number, names: readonly string[]) => {
      const relationships = count === 1 ? "1 relationship" : `${count} relationships`;
      const named = names.length > 0 ? ` (${names.join(", ")})` : "";
      return `${relationships} did not come back${named}: a table or a column is gone.`;
    },
  },
  tidyRelationshipLine: "Tidy line",
  tidyRelationshipLineHint:
    "Redraw the line with the fewest corners that still go around tables, near where it is now",
  moveRelationshipSegment: "Drag to move this part of the line",
  moveRelationshipCorner: "Drag to move this corner",
  groupSelectedTablesHint:
    "Make a group from the selected tables. Shift-click or Shift-drag selects several.",

  canvas: {
    label: "Diagram canvas",
    help: "Drag empty space or hold Space to pan, pinch or wheel to zoom. Press Escape, then Tab, to leave the canvas.",
    nullable: "nullable",
    primaryKey: "Primary key",
    foreignKey: "Foreign key",
    unique: "Unique",
    renameTable: (tableName: string) => `Rename table ${tableName}`,
    toolbar: "Canvas tools",
    selectTool: "Select",
    panTool: "Pan",
    addTable: "Add table",
    placeTableHint:
      "Click the canvas to place the table, or press Enter for the middle of the view. Escape cancels.",
    zoomControls: "Zoom",
    drawingTables: (drawn: number, total: number) => `Drawing tables ${drawn} of ${total}`,
    readOnly: "This diagram is read-only here.",
    clearSelection: "Clear the selection",
    nudgeSelection: (arrowKey: string, isFar: boolean) =>
      `Move the selection ${arrowKey.replace("Arrow", "").toLowerCase()}${isFar ? " four steps" : ""}`,
    nextRegion: "Move to the next region",
    previousRegion: "Move to the previous region",
    narrowTable: "Narrow the selected table",
    widenTable: "Widen the selected table",
    fitTableWidth: "Fit the selected table to its content",
  },
  tablesPanel: {
    noTables: "No tables yet. Press T or Table to add one.",
  },
  /** A playground diagram over its server's table cap (PG-02.2). */
  tableCapReached: (maximumTables: number) =>
    `This instance allows ${maximumTables} ${
      maximumTables === 1 ? "table" : "tables"
    } per diagram in the playground. Save it to an account to add more.`,
  tableEditing: {
    added: (tableName: string) => `Table ${tableName} added`,
    nameTaken: (tableName: string) =>
      `A table named ${tableName} already exists. The old name is kept.`,
    notChanged: "The change was not made",
    duplicate: "Duplicate",
    rename: "Rename table",
    delete: "Delete table",
    deleted: (tableName: string) => `Table ${tableName} deleted`,
    moveFailed: "The table could not be moved; it is back where it was.",
    collapseAll: "Collapse all tables",
    expandAll: "Expand all tables",
    // Undo labels in the design preview's wording (SE-04.3, SE-04.4, owner 2026-12-02).
    labels: {
      add: (tableName: string) => `Table ${tableName} added`,
      rename: (tableName: string, newName: string) => `Table ${tableName} renamed to ${newName}`,
      color: (tableName: string) => `Table ${tableName} color changed`,
      comment: (tableName: string) => `Table ${tableName} comment changed`,
      delete: (tableNames: string[]) =>
        tableNames.length === 1
          ? `Table ${tableNames[0]} deleted`
          : `${tableNames.length} tables deleted`,
      move: (tableNames: string[]) =>
        tableNames.length === 1
          ? `Table ${tableNames[0]} moved`
          : `${tableNames.length} tables moved`,
      /** A drag, in the design preview's words: one table, or several. */
      dragged: (tableCount: number) =>
        tableCount === 1 ? "Table moved" : `${tableCount} tables moved`,
      resize: "Table resized",
      /** Reset all positions (CV-05.2), in the design preview's words. */
      allPositionsReset: "All positions reset",
      widthFitted: (tableName: string) => `Table ${tableName} width fitted`,
      collapse: (tableNames: string[], isCollapsed: boolean) =>
        tableNames.length === 1
          ? `Table ${tableNames[0]} ${isCollapsed ? "collapsed" : "expanded"}`
          : `${tableNames.length} tables ${isCollapsed ? "collapsed" : "expanded"}`,
      lock: (tableNames: string[], isLocked: boolean) =>
        tableNames.length === 1
          ? `Table ${tableNames[0]} ${isLocked ? "locked" : "unlocked"}`
          : `${tableNames.length} tables ${isLocked ? "locked" : "unlocked"}`,
    },
  },
  indexEditing: {
    section: (tableName: string) => `Indexes of ${tableName}`,
    added: (tableName: string) => `Index added to ${tableName}`,
    deleted: (tableName: string) => `Index deleted from ${tableName}`,
    kinds: { primary: "Primary key", unique: "Unique", index: "Index" },
    kindOf: (indexName: string) => `Type of index ${indexName}`,
    nameOf: (indexName: string) => `Name of index ${indexName}`,
    generatedName: "generated",
    columnsOf: (indexName: string) => `Columns of index ${indexName}`,
    deleteIndex: (indexName: string) => `Delete index ${indexName}`,
    gripOf: (indexName: string) =>
      `Reorder index ${indexName}: drag, or press Alt and an arrow key`,
    newIndex: "New index",
    newIndexColumns: "Columns, in the order picked",
    pickTwoColumns: "Pick two or more columns.",
    addIndexTo: (tableName: string) => `Add an index to ${tableName}`,
    add: "Add",
    cancel: "Cancel",
    movedTo: (indexName: string, position: number, indexCount: number) =>
      `Index ${indexName} moved to position ${position} of ${indexCount}`,
    // Undo labels in the design preview's wording (SE-04.3, SE-04.4, owner 2026-12-02).
    labels: {
      add: (tableName: string) => `Index added to ${tableName}`,
      kind: (tableName: string, kindName: string) => `Index in ${tableName} made ${kindName}`,
      columns: (tableName: string) => `Index columns changed in ${tableName}`,
      rename: (tableName: string) => `Index renamed in ${tableName}`,
      move: (tableName: string) => `Index moved in ${tableName}`,
      delete: (tableName: string) => `Index deleted from ${tableName}`,
    },
  },
  relationshipEditing: {
    added: (sourceColumn: string, targetColumn: string) =>
      `Relationship added between ${sourceColumn} and ${targetColumn}`,
    deleted: "Relationship deleted",
    lineNotation: "Line notation",
    lineNotationHint: "How the ends of relationship lines are drawn, for everyone who opens it.",
    notations: { labels: "Labels (1, 0..*)", crows_foot: "Crow's foot" },
    zoomInToLink: "Zoom in to draw relationships from a column.",
    linkDialogTitle: (columnLabel: string) => `Link ${columnLabel} to`,
    linkDialogDescription:
      "Pick the column it refers to. A primary key on either side is the referenced side.",
    linkSearchLabel: "Find a table or column",
    linkSearchPlaceholder: "users.id",
    linkSearchHint: "Type a table or column name.",
    noLinkMatches: "No columns match.",
    // Undo labels in the design preview's wording (SE-04.3, SE-04.4, owner 2026-12-02).
    labels: {
      add: (manyColumn: string, oneColumn: string) =>
        `Relationship added from ${manyColumn} to ${oneColumn}`,
      kind: (isOneToOne: boolean) =>
        `Relationship made ${isOneToOne ? "one-to-one" : "many-to-one"}`,
      change: "Relationship changed",
      swap: "Relationship ends swapped",
      delete: "Relationship deleted",
      bend: "Relationship line moved",
      resetBend: "Relationship line reset",
      tidy: "Relationship line tidied",
      reverseFlow: "Relationship line flow reversed",
    },
  },
  columnEditing: {
    added: (columnName: string, tableName: string) => `Column ${columnName} added to ${tableName}`,
    deleted: (columnName: string, tableName: string) =>
      `Column ${columnName} deleted from ${tableName}`,
    nameTaken: (columnName: string, tableName: string) =>
      `${tableName} already has a column named ${columnName}. The old name is kept.`,
    addColumnTo: (tableName: string) => `Add a column to ${tableName}`,
    customType: (typeText: string, dialectName: string) =>
      `No ${dialectName} type matches. Enter keeps ${typeText || "it"} as a custom type.`,
    commentOnCanvas: (comment: string) => `Comment: ${comment}`,
    // Undo labels in the design preview's wording (SE-04.3, SE-04.4, owner 2026-12-02).
    labels: {
      add: (columnName: string, tableName: string) => `Column ${columnName} added to ${tableName}`,
      change: (tableName: string, columnName: string) =>
        `Column ${tableName}.${columnName} changed`,
      attributes: (tableName: string, columnName: string) =>
        `Attributes of ${tableName}.${columnName} changed`,
      values: (tableName: string, columnName: string) =>
        `Values of ${tableName}.${columnName} changed`,
      enumAdded: (enumName: string, tableName: string, columnName: string) =>
        `Enum ${enumName} added for ${tableName}.${columnName}`,
      enumValues: (enumName: string) => `Values of enum ${enumName} changed`,
      enumRenamed: (oldName: string, newName: string) => `Enum ${oldName} renamed to ${newName}`,
      comment: (action: "added to" | "changed on" | "removed from", columnPath: string) =>
        `Comment ${action} ${columnPath}`,
      delete: (tableName: string, columnName: string) =>
        `Column ${tableName}.${columnName} deleted`,
    },
  },

  // The server build's first-run setup (/setup, SV-03), sign-in (/login, SV-04) and sign-up
  // (/sign-up, AC-01) pages. Errors the server answers show its own message; these are the pages'
  // own words.
  accountPages: {
    setupTitle: "Set up this server",
    setupDescription: "Create the first account. It becomes this server's admin.",
    signInTitle: "Sign in",
    signInDescription: "Sign in with your account on this server.",
    nameLabel: "Name",
    emailLabel: "Email",
    passwordLabel: "Password",
    newPasswordHint: "12 to 128 characters.",
    setupTokenLabel: "Setup token",
    setupTokenHint: "The value of the server's DBTABLESKETCH_SETUP_TOKEN setting.",
    createAccount: "Create admin account",
    creatingAccount: "Creating account...",
    signIn: "Sign in",
    signingIn: "Signing in...",
    signUpTitle: "Create an account",
    signUpDescription: "Create your account on this server.",
    signUp: "Create account",
    signingUp: "Creating account...",
    noAccountYet: "No account yet?",
    createAnAccount: "Create an account",
    tryWithoutAccount: "Try without an account",
    alreadyHaveAccount: "Already have an account?",
    signUpClosed: "Sign-up is closed on this instance. Ask its admin for an account.",
    backToSignIn: "Back to sign in",
    unreachable: "Could not reach the server. Check your connection and try again.",
    unexpectedAnswer: "The server gave an unexpected answer. Try again in a moment.",
    setupStatusFailed: (reason: string) => `Could not check this server's setup: ${reason}`,
    signInAgainIn: (seconds: number) => {
      if (seconds < 60) {
        return `You can try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`;
      }
      const minutes = Math.ceil(seconds / 60);
      return `You can try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
    },
  },
  /** The invitation page (/invite, TM-01.3). */
  invitationPage: {
    title: "Invitation",
    loading: "Reading the invitation...",
    joinTeam: (teamName: string) => `Join ${teamName}`,
    invitedBy: (inviterName: string, teamName: string) =>
      `${inviterName} invited you to the team ${teamName}.`,
    team: "Team",
    inviter: "Invited by",
    role: "Role",
    roleNames: { member: "Member", admin: "Admin" },
    email: "Invited email",
    signInOrCreate: "Sign in with the invited email, or create an account for it.",
    signInOnly:
      "Sign in with the invited email. Creating an account is closed on this server: ask its admin for one.",
    emailHint: "The account gets the invited email.",
    back: "Back",
    signedInAs: (email: string) => `You are signed in as ${email}.`,
    join: "Join",
    joining: "Joining...",
    joined: (teamName: string) => `You joined ${teamName}.`,
    otherAccount: (invitedEmail: string, email: string) =>
      `This invitation is for ${invitedEmail}, and you are signed in as ${email}. Sign out to use the invited email.`,
    signOut: "Sign out",
    signingOut: "Signing out...",
    notNow: "Not now",
    notFound:
      "This invitation does not work. It may have been used, withdrawn or replaced, or it is older than 7 days. Ask for a new one.",
    openApp: "Open the app",
    instanceTitle: (inviterName: string, appName: string) =>
      `${inviterName} invited you to ${appName}`,
    instanceDescription:
      "With an account you keep your diagrams on this server and can work on them with others.",
    createInvitedAccount: "Create an account for the invited email.",
    hasAccount: (email: string) =>
      `You have an account already and are signed in as ${email}. This invitation is only for somebody without one.`,
    otherHasAccount: (invitedEmail: string, email: string) =>
      `You have an account already and are signed in as ${email}. This invitation makes one for ${invitedEmail}. Sign out to use it.`,
    failed: "The invitation could not be read.",
    tryAgain: "Try again",
  },
  /** /settings/teams and one team's page (TM-01, TM-02.6). */
  /** The places of an account's diagrams (DM-06). */
  accountPlaces: {
    /** Before the shown place's name, for screen readers. */
    place: "Place:",
    choosePlace: "Places",
    personal: "Personal",
    shared: "Shared with me",
    /** A team whose name is not known yet. */
    team: "Team",
    saveIn: "Save in",
    teamGone: "You are not in this team any more, so nothing was saved in it.",
  },
  teamSettings: {
    teams: "Teams",
    teamsDescription:
      "The people of a team work on its diagrams together. Anybody can make a team and invite others with a link.",
    noTeams: "You are in no team yet. Make one, or open the link somebody invited you with.",
    newTeam: "New team",
    newTeamDescription: "You become its owner and can then invite people.",
    teamName: "Team name",
    createTeam: "Create team",
    allTeams: "All teams",
    loading: "Loading...",
    listFailed: "Could not load your teams.",
    teamFailed: "Could not load the team.",
    notFound:
      "You are in no team with this address. It may have been deleted, or you are no longer in it.",
    tryAgain: "Try again",
    cancel: "Cancel",
    close: "Close",
    roleNames: { member: "Member", admin: "Admin", owner: "Owner" },
    roleHints: {
      member: "Sees the team and creates diagrams in it.",
      admin: "Also runs the team, with full access to all its diagrams.",
    },
    yourRole: (roleName: string) => `Your role: ${roleName}`,
    save: "Save",
    renamed: "Team name saved.",
    members: "Members",
    memberCount: (count: number) => (count === 1 ? "1 person" : `${count} people`),
    you: "(you)",
    roleOf: (name: string, roleName: string) => `Role of ${name}: ${roleName}`,
    roleChanged: (name: string, roleName: string) => `${name} has the role ${roleName} now.`,
    remove: "Remove",
    removeMember: (name: string) => `Remove ${name}`,
    removeTitle: (name: string) => `Remove ${name}?`,
    removeDescription: (name: string, teamName: string) =>
      `${name} can no longer open ${teamName} or its diagrams. The diagrams they created stay in the team.`,
    removed: (name: string) => `${name} is no longer in the team.`,
    lowerOwnRoleTitle: (roleName: string) => `Give yourself the role ${roleName}?`,
    lowerOwnRoleDescription:
      "You can then do less in this team, and only somebody else can give you your role back.",
    lowerOwnRole: "Change my role",
    invite: "Invite",
    inviteTitle: "Invite somebody",
    inviteDescription:
      "You get a link to give to them. It works once, for 7 days, and only for this email.",
    email: "Email",
    role: "Role",
    makeLink: "Create link",
    linkTitle: "Invitation link",
    linkDescription: (email: string) =>
      `Give this link to ${email}. It is shown only now: when you close this, nobody can see it again. You can always make a new one.`,
    link: "Link",
    copyLink: "Copy link",
    linkCopied: "Link copied.",
    linkNotCopied: "The browser did not let the link be copied. It is selected: copy it yourself.",
    done: "Done",
    invitations: "Pending invitations",
    noInvitations: "Nobody has an invitation that is still open.",
    invitationDetails: (roleName: string, inviterName: string, date: string) =>
      `${roleName}, invited by ${inviterName}, until ${date}`,
    revoke: "Revoke",
    revokeInvitation: (email: string) => `Revoke the invitation of ${email}`,
    revoked: (email: string) => `The invitation of ${email} no longer works.`,
    leave: "Leave team",
    leaveHint: "You lose access to the team and its diagrams. The ones you created stay in it.",
    leaveTitle: (teamName: string) => `Leave ${teamName}?`,
    left: (teamName: string) => `You left ${teamName}.`,
    onlyOwnerTitle: "You are the only owner",
    onlyOwnerDescription:
      "A team needs an owner. Make another member an owner first, or delete the team.",
    deleteTeam: "Delete team",
    deleteHint: "Deletes the team and all its diagrams for everybody.",
    deleteTitle: (teamName: string) => `Delete ${teamName}?`,
    countingDiagrams: "Counting the diagrams...",
    deleteWarning: (diagramCount: number | null) => {
      if (diagramCount === null) {
        return "This deletes the team and all its diagrams. This cannot be undone.";
      }
      if (diagramCount === 0) {
        return "This deletes the team. It has no diagrams. This cannot be undone.";
      }
      const diagrams = diagramCount === 1 ? "its diagram" : `its ${diagramCount} diagrams`;
      return `This deletes the team and ${diagrams}. This cannot be undone.`;
    },
    typeName: "Type the team's name to confirm",
    typeNameHint: (teamName: string) => `Type ${teamName} exactly as shown.`,
    deleted: (teamName: string) => `${teamName} was deleted.`,
  },
  /** The server build's settings pages (/settings/..., SV-05.1, AC-01.5). */
  settingsPages: {
    open: "Settings",
    title: "Settings",
    backToDiagrams: "Back to diagrams",
    navigationLabel: "Settings sections",
    account: "Account",
    notifications: "Notifications",
    auditLog: "Audit log",
    instance: "Instance",
    instanceDescription: "Settings for everyone on this server. Only its admin sees them.",
    nameLabel: "Name",
    emailLabel: "Email",
    signUpOpenLabel: "Public sign-up",
    signUpOpenHint:
      "Anyone who can reach this server can create an account. While it is off, the sign-in page has no link to sign-up.",
    invitationsCreateAccountsLabel: "Accounts by invitation",
    invitationsCreateAccountsHint:
      "Somebody invited to a team or a diagram can create an account with the invited email, also while public sign-up is off.",
    playgroundOpenLabel: "Playground without an account",
    playgroundOpenHint:
      "Anyone who can reach this server can draw at /draw without signing in. Their diagrams stay in their own browser, but for the copies they share with a snapshot link, which this server keeps.",
    playgroundTableCapLabel: "Tables per playground diagram",
    playgroundTableCapHint:
      "The most tables a diagram at /draw may have, from 1 to 10000. Leave it empty for no limit. Diagrams in an account have none.",
    snapshotExpiryLabel: "Snapshot links expire",
    snapshotExpiryHint:
      "A link expires 30 days after it was made when nobody opens it, and a year after it was last opened. Its copy of the diagram is then deleted when the next link is made. Links made before you turn this on count too. While it is off, this server keeps every copy for good.",
    apiOpenLabel: "API for programs",
    apiOpenHint:
      "Programs can list diagrams and read each of them whole, at /v1 with an API token. While it is off, every request there is refused. The tokens are kept and work again once it is on.",
    apiRequestsPerMinuteLabel: "API requests per minute",
    apiRequestsPerMinuteHint:
      "Keeps one program from taking the server for itself: the most requests a minute with one API token, from 1 to 100000. Requests without a working token are counted for the address they come from. Leave it empty for no limit.",
    apiRequestsPerMinuteInvalid: "Give a whole number from 1 to 100000, or nothing for no limit.",
    mcpAnonymousLabel: "Diagram links without a token",
    mcpAnonymousHint:
      "Any program that can reach this server can send a schema to /mcp without an API token and gets a link that opens it as a diagram. Strangers can then use this server's time for that. Nothing they send is stored, and they can read and change nothing here.",
    auditDaysLabel: "Keep log for days",
    auditDaysHint:
      "How long the audit log of this server and those of its teams keep an event, from 30 to 3650 days. Older events are deleted once a day.",
    auditDaysInvalid: "Give a whole number of days from 30 to 3650.",
    playgroundTableCapInvalid: "Give a whole number from 1 to 10000, or nothing for no limit.",
    save: "Save",
    saving: "Saving...",
    saved: "Settings saved.",
    loading: "Loading...",
    loadFailed: "Could not load the settings.",
    tryAgain: "Try again",
    profile: "Profile",
    profileDescription: "Your name and the email you sign in with.",
    currentPasswordLabel: "Current password",
    emailChangeHint: "Enter your current password to change your email.",
    profileSaved: "Profile saved.",
    password: "Password",
    passwordDescription: "Change the password you sign in with.",
    newPasswordLabel: "New password",
    changePassword: "Change password",
    changingPassword: "Changing password...",
    passwordChanged:
      "Password changed. You stay signed in here; every other browser and device is signed out.",
    session: "Session",
    sessionDescription: "Sign out of this browser, or of every browser and device at once.",
    signOut: "Sign out",
    signingOut: "Signing out...",
    /** The avatar in the corner of the dashboard and the settings pages. */
    accountMenu: "Your account",
    profileSettings: "Profile settings",
    notSignedOut: "You are still signed in.",
    signOutEverywhere: "Sign out everywhere",
    signOutEverywhereTitle: "Sign out on every device and browser?",
    signOutEverywhereDescription:
      "Every session of your account ends, this one too. You sign in again on each device.",
    cancel: "Cancel",
    deleteAccount: "Delete account",
    deleteAccountDescription: "Delete your account and every diagram you saved on this server.",
    deletingAccount: "Deleting account...",
    adminCannotDeleteAccount:
      "You are the last admin, so you cannot delete your account. Make somebody else an admin first.",
    deleteAccountTitle: "Delete your account?",
    countingDiagrams: "Counting your diagrams...",
    deleteAccountWarning: (diagramCount: number) => {
      if (diagramCount === 0) {
        return "This deletes your account. You have no diagrams. This cannot be undone.";
      }
      const diagrams = diagramCount === 1 ? "your diagram" : `your ${diagramCount} diagrams`;
      return `This deletes your account and ${diagrams}. This cannot be undone.`;
    },
    deleteAccountWarningWithoutCount:
      "This deletes your account and every diagram you saved. This cannot be undone.",
    teamsDeletedWithAccount: (teamNames: string) =>
      `Teams deleted with their diagrams, since nobody else is in them: ${teamNames}.`,
    teamsNeedingOwner: (teamNames: string) =>
      `You are the only owner of ${teamNames}. Make another member an owner first, or delete the team.`,
    deletePasswordLabel: "Password",
    deleteConfirmationLabel: "Type your email to confirm",
    deleteConfirmationHint: (email: string) =>
      `Type ${email} exactly as shown, without regard to case.`,
    updateCheckModeLabel: "Update check",
    updateCheckOff: "Off",
    updateCheckOffHint: "Never asks GitHub.",
    updateCheckManual: "Manual",
    updateCheckManualHint: "Asks only when you click Check for updates.",
    updateCheckDaily: "Daily",
    updateCheckDailyHint: "Asks once a day.",
    updatesHeading: "Updates",
    updatesDescription: "The version this server runs, and whether a newer release is out.",
    runningVersion: (version: string, channel: string) => `Version ${version} (${channel})`,
    checkForUpdates: "Check for updates",
    checkingForUpdates: "Checking...",
    updateStatusLoadFailed: "Could not load the update check.",
    releaseBuildsOnly: "Update check works on release builds",
    latestVersion: "You are on the latest version",
    checkedAt: (time: string) => `Checked ${time}`,
    couldNotCheck: "Could not check for updates",
    triedAt: (time: string) => `Tried ${time}`,
    newerVersionAvailable: (version: string) => `Version ${version} is available`,
    publishedOn: (date: string) => `Published ${date}`,
    releaseNotesLabel: "Release notes",
    releaseNotesLink: "Release notes on GitHub",
    upgradeWith: "Upgrade with",
    downloadNewRelease: "Download the new release",
  },
  /** What ServerStorage says when the server gives no API answer (server mode, SV-06). */
  serverStorage: {
    unreachable: "Could not reach the server. Check your connection and try again.",
    unexpectedAnswer: "The server gave an unexpected answer. Try again in a moment.",
  },
  /** The server dashboard (DM-01, DM-11). */
  dashboard: {
    /** A card's edited or created time under a minute ago (DM-11.2). */
    justNow: "just now",
    /** The label of the list of cards, for screen readers (DM-01.1). */
    yourDiagrams: "Your diagrams",
    loading: "Loading your diagrams...",
    loadFailedTitle: "Your diagrams cannot be shown",
    tryAgain: "Try again",
    /** The first-use state (DM-01.4). */
    noDiagramsYet: "No diagrams yet",
    firstUseHint: "Start from an empty canvas, or import the SQL of a database you already have.",
    newDiagram: "New diagram",
    import: "Import",
    /** A card's table count (DM-01.7, DM-11.1). */
    tableCount: describeDashboardTableCount,
    edited: (when: string) => `Edited ${when}`,
    /**
     * A card's link as screen readers name it (DM-11.5): one short sentence, such as
     * "orders, MySQL, 7 tables, public, edited 5 minutes ago"; `editedText` is the card's edited
     * time and `visibility` its Public or Private (DM-09.3).
     */
    cardLinkName: ({
      name,
      dialect,
      tableCount,
      visibility,
      editedText,
    }: {
      name: string;
      dialect: string;
      tableCount: number;
      visibility: string;
      editedText: string;
    }) =>
      `${name}, ${dialect}, ${describeDashboardTableCount(tableCount).toLowerCase()}, ${visibility}, edited ${editedText}`,
    created: (when: string) => `Created ${when}`,
    /** All diagrams or Favorites (DM-10.3), named for screen readers. */
    show: "Show",
    allDiagrams: "All diagrams",
    favorites: "Favorites",
    /** The sort menu (DM-01.2). */
    sortDiagrams: "Sort diagrams",
    sortBy: (choice: string) => `Sort: ${choice}`,
    sortEdited: "Last edited",
    sortCreated: "Created",
    sortName: "Name",
    /** The Favorites view with no starred diagram (DM-10.3). */
    noFavorites: "Star a diagram to find it here.",
    /** A card's star (DM-10.2). */
    addToFavorites: "Add to favorites",
    removeFromFavorites: "Remove from favorites",
    favoriteFailed: "Could not change the favorite",
    /** A card's menu (DM-11.3), from its button or a right-click. */
    diagramActions: "Diagram actions",
    open: "Open",
    openInNewTab: "Open in a new tab",
    edit: "Edit",
    makeCopy: "Make a copy",
    delete: "Delete",
    /** Delete's question under "Delete <name>?" (DM-01.5). */
    deleteDescription: "This cannot be undone.",
    deleteFailed: "Could not delete the diagram",
    /** The card's Edit dialog (DM-08.1 to DM-08.3). */
    editDialog: {
      title: "Edit diagram",
      description: "The name and description are saved on the server.",
      nameLabel: "Name",
      descriptionLabel: "Description",
      nameRequired: "A diagram needs a name.",
      conflict: "This diagram was changed elsewhere. Reload the dashboard and try again.",
      save: "Save",
      cancel: "Cancel",
    },
  },
};
