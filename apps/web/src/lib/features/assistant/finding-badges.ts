// The findings of the reviews in a chat (AI-04): the card of each, and which tables have a badge for them
// on the canvas. A finding is in the chat alone, so nobody else sees one.
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { StoredFinding } from "./assistant-chat-state.svelte.ts";
import type { AssistantFinding, ChatMessage, FindingPlace } from "./assistant-chat.ts";

/** A table with findings that were not dismissed, and the card its badge opens. */
export type TableWithFindings = { tableId: string; findingCount: number; first: FindingPlace };

/** The cards of new findings. One about a table nobody has cannot be applied, whatever it changes. */
export function findingCards(findings: readonly StoredFinding[]): AssistantFinding[] {
  return findings.map((finding) => ({
    title: finding.title,
    reason: finding.reason,
    tableIds: finding.tableIds,
    unknownTables: finding.unknownTables,
    hasChange: finding.operations !== undefined && finding.unknownTables.length === 0,
    changeProblem: finding.isChangeLost
      ? assistantMessages.isNotStored
      : (finding.changeProblem ?? null),
    isDismissed: false,
  }));
}

/** The tables in the order of the chat, each with its open findings of every answer. */
export function tablesWithFindings(messages: readonly ChatMessage[]): TableWithFindings[] {
  const tables = new Map<string, TableWithFindings>();
  for (const message of messages) {
    const findings = message.author === "assistant" ? (message.findings ?? []) : [];
    for (const [position, { tableIds, isDismissed }] of findings.entries()) {
      for (const tableId of isDismissed ? [] : tableIds) {
        const first = tables.get(tableId)?.first ?? { answerId: message.id, position };
        const findingCount = (tables.get(tableId)?.findingCount ?? 0) + 1;
        tables.set(tableId, { tableId, findingCount, first });
      }
    }
  }
  return [...tables.values()];
}
