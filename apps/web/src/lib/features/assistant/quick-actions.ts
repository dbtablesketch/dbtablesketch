// The four things people ask first (AI-02): what each is called, when it can be chosen, and the tables it
// is about. The panel, the AI menu and the command palette all go by this. What is sent is in
// `quick-action-texts.ts`, which comes with the panel only.
import type { CommandId } from "#lib/commands/command-registry.ts";
import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

export type QuickActionId = "generate" | "review" | "explain" | "add";

export const quickActionIds: readonly QuickActionId[] = ["generate", "review", "explain", "add"];

export const quickActionCommandIds = {
  generate: "assistant.generateSchema",
  review: "assistant.reviewSchema",
  explain: "assistant.explainSchema",
  add: "assistant.addTables",
} as const satisfies Record<QuickActionId, CommandId>;

/** What the quick actions go by in the open diagram. */
export type QuickActionDiagram = {
  tableCount: () => number;
  selectedTableIds: () => readonly string[];
};

/** A quick action that was chosen, about the tables that were selected then (AI-02.3). */
export type ChosenQuickAction = { id: QuickActionId; tableIds: readonly string[] };

/** What it is called: Review and Explain say how many tables they are about while some are selected. */
export function quickActionLabel(id: QuickActionId, diagram: QuickActionDiagram): string {
  const { labels, labelsForTables } = assistantCommandMessages.quickActions;
  const selectedCount = diagram.selectedTableIds().length;
  return (id === "review" || id === "explain") && selectedCount > 0
    ? labelsForTables[id](selectedCount)
    : labels[id];
}

/** Why it cannot be chosen now; null when it can. */
export function quickActionProblem(id: QuickActionId, diagram: QuickActionDiagram): string | null {
  return id !== "generate" && diagram.tableCount() === 0
    ? assistantCommandMessages.quickActions.noTables
    : null;
}
