// The quick actions (AI-02): their names, when they can be chosen, what they send, and the commands.
import { describe, expect, test, vi } from "vitest";

import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type { RightPanelTab } from "#lib/state/layout-state.svelte.ts";

import { createAssistantCommands } from "./assistant-commands.ts";
import { AssistantOpening } from "./assistant-opening.svelte.ts";
import { draftWithQuickAction, wholeMessageOf } from "./quick-action-texts.ts";
import {
  quickActionIds,
  quickActionLabel,
  quickActionProblem,
  type QuickActionDiagram,
} from "./quick-actions.ts";

const diagramWith = (tableCount: number, selectedTableIds: string[] = []): QuickActionDiagram => ({
  tableCount: () => tableCount,
  selectedTableIds: () => selectedTableIds,
});
const labelsOn = (diagram: QuickActionDiagram) =>
  quickActionIds.map((id) => quickActionLabel(id, diagram));

test("AI-02.1 without tables only Generate schema can be chosen, and the others say why", () => {
  const problemsOn = (diagram: QuickActionDiagram) =>
    quickActionIds.map((id) => quickActionProblem(id, diagram));
  const noTables = "The diagram has no tables yet.";
  expect(problemsOn(diagramWith(0))).toEqual([null, noTables, noTables, noTables]);
  expect(problemsOn(diagramWith(1))).toEqual([null, null, null, null]);
});

test("AI-02.3 Review and Explain say how many tables they are about", () => {
  expect(labelsOn(diagramWith(3))).toEqual([
    "Generate schema",
    "Review schema",
    "Explain schema",
    "Add tables",
  ]);
  expect(labelsOn(diagramWith(3, ["users"]))).toEqual([
    "Generate schema",
    "Review 1 table",
    "Explain 1 table",
    "Add tables",
  ]);
  expect(labelsOn(diagramWith(3, ["users", "orders", "posts"]))).toEqual([
    "Generate schema",
    "Review 3 tables",
    "Explain 3 tables",
    "Add tables",
  ]);
});

test("AI-02.1 AI-02.3 Review and Explain are whole messages, which say what they are about", () => {
  expect(wholeMessageOf({ id: "review", tableIds: [] })).toMatch(/^Review this schema\./);
  expect(wholeMessageOf({ id: "explain", tableIds: ["users"] })).toMatch(
    /^Explain the selected table\./,
  );
  expect(wholeMessageOf({ id: "explain", tableIds: ["users", "orders"] })).toMatch(
    /^Explain the 2 selected tables\./,
  );
  expect(wholeMessageOf({ id: "generate", tableIds: [] })).toBeNull();
  expect(wholeMessageOf({ id: "add", tableIds: ["users"] })).toBeNull();
});

describe("AI-02.1 the text in the field", () => {
  const { generate, add } = assistantMessages.quickActions.beginnings;

  test("is the beginning of a sentence, once", () => {
    const draft = draftWithQuickAction("", { id: "generate", tableIds: [] });
    expect(draft).toBe(generate);
    expect(draftWithQuickAction(draft, { id: "generate", tableIds: [] })).toBe(generate);
    expect(draftWithQuickAction(draft, { id: "add", tableIds: [] })).toBe(add);
  });

  test("keeps what the person typed", () => {
    expect(draftWithQuickAction("wishlists", { id: "add", tableIds: [] })).toBe(`${add}wishlists`);
    expect(draftWithQuickAction(`${generate}a clinic`, { id: "add", tableIds: [] })).toBe(
      `${add}a clinic`,
    );
    expect(draftWithQuickAction("wishlists", { id: "review", tableIds: [] })).toBe("wishlists");
  });
});

function openCommands(diagram: QuickActionDiagram) {
  const layout = {
    isRightPanelOpen: false,
    rightPanelTab: "issues" as RightPanelTab,
    setRightPanelOpen: vi.fn(),
    showRightPanelTab(tab: RightPanelTab) {
      this.rightPanelTab = tab;
      this.isRightPanelOpen = true;
    },
  };
  const opening = new AssistantOpening(layout, diagram);
  const commands = createAssistantCommands(opening, () => true);
  const commandWithId = (commandId: string) => commands.find(({ id }) => id === commandId)!;
  return { layout, opening, commandWithId };
}

test("AI-02.2 a command opens the panel, and keeps the tables selected at that moment", () => {
  const selectedTableIds = ["users", "orders"];
  const { layout, opening, commandWithId } = openCommands(diagramWith(3, selectedTableIds));
  const explain = commandWithId("assistant.explainSchema");
  expect(explain.label).toBe("Explain 2 tables with the assistant");
  explain.run?.();
  selectedTableIds.pop();
  expect(layout).toMatchObject({ isRightPanelOpen: true, rightPanelTab: "assistant" });
  expect(opening.isFocusWanted).toBe(true);
  expect(opening.waitingAction).toEqual({ id: "explain", tableIds: ["users", "orders"] });
});

test("AI-02.2 what waited is dropped when the tab is gone, and when only the tab is asked for", () => {
  const { opening, commandWithId } = openCommands(diagramWith(3));
  commandWithId("assistant.reviewSchema").run?.();
  opening.noteTabGone();
  expect(opening.waitingAction).toBeNull();
  commandWithId("assistant.reviewSchema").run?.();
  commandWithId("assistant.ask").run?.();
  expect(opening.waitingAction).toBeNull();
});

test("AI-02.1 AI-02.2 without tables the commands of the other three say why they cannot run", () => {
  const { commandWithId } = openCommands(diagramWith(0));
  expect(commandWithId("assistant.generateSchema").isAvailable?.()).toBe(true);
  for (const commandId of [
    "assistant.reviewSchema",
    "assistant.explainSchema",
    "assistant.addTables",
  ]) {
    expect(commandWithId(commandId).isAvailable?.()).toBe(false);
    expect(commandWithId(commandId).unavailableReason?.()).toBe("The diagram has no tables yet.");
  }
});
