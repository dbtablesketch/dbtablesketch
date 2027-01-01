// Which File menu commands each mode registers (D2 of the server-saving plan): server mode never
// offers another save place, so Save as, the autosave switch and the linked-file items are left
// out there, and static mode keeps all of them (PG-11.1, PG-17.2, PG-09.8). Preferences is in both
// modes; server mode's shows only its View section (CV-25.1).
import { describe, expect, test, vi } from "vitest";

import { messages } from "#lib/i18n/en.ts";

import { CommandRegistry, type CommandId, type EditorCommand } from "./command-registry.ts";
import { createEditorCommands, staticModeOnlyCommandIds } from "./editor-commands.ts";

// app-info.ts reads the build's globals, which Vitest does not define; the commands need only docsUrl.
vi.mock("#lib/app-info.ts", () => ({ docsUrl: "https://docs.example.test/" }));

/** A dependency the commands only call when run: any property reads as a function doing nothing. */
function unusedDependency<Dependency>(): Dependency {
  return new Proxy({}, { get: () => () => undefined }) as Dependency;
}

/** What of the diagram the commands go by; without it nothing keeps it from being changed. */
type DiagramNow = {
  canSave?: boolean;
  canKeep?: boolean;
  isEditable?: boolean;
  isLocked?: boolean;
  mayLock?: boolean;
  setDiagramLocked?: (isDiagramLocked: boolean) => Promise<void>;
  isTabReadOnly?: boolean;
  toggleTabReadOnly?: () => void;
  hasOtherDiagrams?: boolean;
  openTour?: () => void;
  installAppCommand?: EditorCommand;
};

function editorCommands(
  isOnServer: boolean,
  saveToAccount?: () => void,
  diagramNow: DiagramNow = {},
) {
  const registry = new CommandRegistry();
  registry.register(...editorCommandList(isOnServer, saveToAccount, diagramNow));
  return registry;
}

/** In the order in which the command palette lists them. */
function editorCommandList(
  isOnServer: boolean,
  saveToAccount?: () => void,
  diagramNow: DiagramNow = {},
) {
  return createEditorCommands({
    diagramCommands: {
      ...unusedDependency(),
      history: null,
      canSave: () => diagramNow.canSave ?? true,
      canKeep: () => diagramNow.canKeep ?? true,
      setDiagramLocked: diagramNow.setDiagramLocked ?? (async () => undefined),
    },
    actions: unusedDependency(),
    columnActions: unusedDependency(),
    relationshipActions: unusedDependency(),
    indexActions: unusedDependency(),
    clipboard: unusedDependency(),
    notesAndGroups: unusedDependency(),
    addNoteForWriting: () => undefined,
    lineTableIds: () => [],
    closeDiagram: () => undefined,
    startNewDiagram: () => undefined,
    openShortcutsSheet: () => undefined,
    openTour: diagramNow.openTour ?? (() => undefined),
    installAppCommand: diagramNow.installAppCommand,
    hasOtherDiagrams: diagramNow.hasOtherDiagrams,
    openAboutDialog: () => undefined,
    openPreferences: () => undefined,
    openFromDevice: () => undefined,
    openFromBrowser: () => undefined,
    takeToAi: () => undefined,
    tagVersion: () => undefined,
    diagramLock: {
      isLocked: () => diagramNow.isLocked ?? false,
      isOffered: () => diagramNow.mayLock ?? true,
    },
    tabReadOnly: {
      isOn: () => diagramNow.isTabReadOnly ?? false,
      toggle: diagramNow.toggleTabReadOnly ?? (() => undefined),
      isOffered: () => diagramNow.mayLock ?? true,
    },
    autosave: { isOn: () => true, toggle: () => undefined },
    setCommentsShown: () => undefined,
    canvas: unusedDependency(),
    index: unusedDependency(),
    layout: unusedDependency(),
    selection: unusedDependency(),
    viewport: unusedDependency(),
    isEditable: () => diagramNow.isEditable ?? true,
    saveToAccount,
    isOnServer,
  });
}

const hiddenInServerMode: CommandId[] = [
  "file.saveAs",
  "file.autosave",
  "file.linkedFile",
  "file.unlinkFile",
];

describe("editor commands by mode", () => {
  test("DM-03.1 server mode registers Save but not Save as, the autosave switch or the linked-file items", () => {
    const registry = editorCommands(true);
    expect(registry.find("file.save")).toBeDefined();
    for (const commandId of hiddenInServerMode) {
      expect(registry.find(commandId), commandId).toBeUndefined();
    }
    expect([...staticModeOnlyCommandIds].sort()).toEqual([...hiddenInServerMode].sort());
    // Make a copy stays: it creates the copy on the server.
    expect(registry.find("file.makeCopy")).toBeDefined();
  });

  test("DM-03.1 server mode's File > Open names this server for the diagram list", () => {
    expect(editorCommands(true).find("file.openFromBrowser")?.label).toBe(
      messages.menus.openFromServer,
    );
    expect(editorCommands(false).find("file.openFromBrowser")?.label).toBe(
      messages.menus.openFromBrowser,
    );
  });

  test("static mode keeps Save as, the autosave switch, the linked-file items and Preferences", () => {
    const registry = editorCommands(false);
    const staticModeCommandIds: CommandId[] = [...hiddenInServerMode, "file.preferences"];
    for (const commandId of staticModeCommandIds) {
      expect(registry.find(commandId), commandId).toBeDefined();
    }
  });

  test("PG-03.1 only the playground registers Save to account", () => {
    const saveToAccount = vi.fn();
    const command = editorCommands(false, saveToAccount).find("file.saveToAccount");
    expect(command?.label).toBe("Save to account");
    command?.run?.();
    expect(saveToAccount).toHaveBeenCalledOnce();
    expect(editorCommands(false).find("file.saveToAccount")).toBeUndefined();
    expect(editorCommands(true).find("file.saveToAccount")).toBeUndefined();
  });

  test("NV-10.2 both modes register Take the tour", () => {
    for (const isOnServer of [true, false]) {
      const openTour = vi.fn();
      const command = editorCommands(isOnServer, undefined, { openTour }).find("help.tour");
      expect(command?.label).toBe("Take the tour");
      command?.run?.();
      expect(openTour).toHaveBeenCalledOnce();
    }
  });

  test("NV-10.2 PG-18.6 Install app comes after Take the tour and before About, and only where it is given", () => {
    const helpCommandIds = (installAppCommand?: EditorCommand) =>
      editorCommandList(false, undefined, { installAppCommand })
        .map(({ id }) => id)
        .filter((id) => id.startsWith("help."));
    const withoutIt = ["help.keyboardShortcuts", "help.docs", "help.tour", "help.about"];
    expect(helpCommandIds()).toEqual(withoutIt);
    expect(helpCommandIds({ id: "help.installApp", label: "Install app" })).toEqual(
      withoutIt.toSpliced(3, 0, "help.installApp"),
    );
  });

  test("NV-10.3 where no other diagram can be opened, Open and Make a copy are left out", () => {
    const registry = editorCommands(false, undefined, { hasOtherDiagrams: false });
    for (const commandId of ["file.open", "file.openFromBrowser", "file.makeCopy"] as const) {
      expect(registry.find(commandId), commandId).toBeUndefined();
      expect(editorCommands(false).find(commandId), commandId).toBeDefined();
    }
    expect(registry.find("file.save")).toBeDefined();
  });

  test("VH-01.1 both modes register Tag a version", () => {
    expect(editorCommands(true).find("file.tagVersion")?.label).toBe("Tag a version");
    expect(editorCommands(false).find("file.tagVersion")?.label).toBe("Tag a version");
  });

  test("DM-12.1 one item locks the diagram and unlocks it", () => {
    const setDiagramLocked = vi.fn(async () => undefined);
    for (const isOnServer of [true, false]) {
      const lock = editorCommands(isOnServer, undefined, { setDiagramLocked });
      expect(lock.find("file.lockDiagram")?.label).toBe("Lock diagram");
      lock.run("file.lockDiagram");
      expect(setDiagramLocked).toHaveBeenLastCalledWith(true);

      const unlock = editorCommands(isOnServer, undefined, { setDiagramLocked, isLocked: true });
      expect(unlock.find("file.lockDiagram")?.label).toBe("Unlock diagram");
      unlock.run("file.lockDiagram");
      expect(setDiagramLocked).toHaveBeenLastCalledWith(false);
    }
  });

  test("DM-12.9 both modes have Read-only as a switch, for a person who may edit alone", () => {
    for (const isOnServer of [false, true]) {
      const toggleTabReadOnly = vi.fn();
      const command = editorCommands(isOnServer, undefined, { toggleTabReadOnly }).find(
        "view.readOnly",
      );
      expect(command?.label).toBe("Read-only");
      expect(command?.isChecked?.()).toBe(false);
      command?.run?.();
      expect(toggleTabReadOnly).toHaveBeenCalledOnce();
      const isOn = editorCommands(isOnServer, undefined, { isTabReadOnly: true });
      expect(isOn.find("view.readOnly")?.isChecked?.()).toBe(true);
      const withView = editorCommands(isOnServer, undefined, { mayLock: false });
      expect(withView.find("view.readOnly")).toBeUndefined();
    }
  });

  test("DM-12.3 on a locked diagram what keeps it as it is works, and what changes it does not", () => {
    const registry = editorCommands(false, undefined, {
      isLocked: true,
      isEditable: false,
      canSave: false,
    });
    const isAvailable = (commandId: CommandId) => registry.find(commandId)?.isAvailable?.() ?? true;
    for (const commandId of [
      "file.saveAs",
      "file.tagVersion",
      "file.lockDiagram",
      "file.export",
      "file.versionHistory",
    ] as const) {
      expect(isAvailable(commandId), commandId).toBe(true);
    }
    for (const commandId of ["file.save", "file.settings", "file.import"] as const) {
      expect(isAvailable(commandId), commandId).toBe(false);
    }
    // Something not saved yet lets Save work, but not Diagram settings.
    const unsaved = editorCommands(false, undefined, { isLocked: true, isEditable: false });
    expect(unsaved.find("file.save")?.isAvailable?.()).toBe(true);
    expect(unsaved.find("file.settings")?.isAvailable?.()).toBe(false);
  });

  test("DM-12.5 the item is not offered to somebody who may not lock", () => {
    const registry = editorCommands(true, undefined, { mayLock: false });
    expect(registry.find("file.lockDiagram")).toBeUndefined();
  });

  test("CV-25.1 both modes register Preferences", () => {
    expect(editorCommands(true).find("file.preferences")).toBeDefined();
    expect(editorCommands(false).find("file.preferences")).toBeDefined();
  });
});
