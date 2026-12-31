// Several findings as one change (AI-04.4): their operations in the order of their cards. Each was tried
// alone, so two of them can still be in each other's way. Then both are named, and nothing is applied.
import type { Operation } from "@dbtablesketch/core-protocol";

import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";

import type { AnswerChanges } from "./assistant-chat-state.svelte.ts";

export type ChosenFinding = { title: string; changes: AnswerChanges };

/** Why changes do not run, and at which operation if one is to blame; null when they run. */
export type RunProblem = { problem: string; operationIndex: number | null } | null;
export type RunChanges = (changes: AnswerChanges) => Promise<RunProblem>;

export function changesTogether(findings: readonly ChosenFinding[]): AnswerChanges {
  return {
    operations: findings.flatMap(({ changes }) => changes.operations),
    needsIds: false,
    names: Object.assign({}, ...findings.map(({ changes }) => changes.names)) as Record<
      string,
      string
    >,
  };
}

/**
 * Why the findings cannot be applied together, in words; null when they can. They have to run in either
 * order: a card that deletes what an earlier one changes would run, and take that change away unseen.
 * At most two runs for all of them, and one for each finding before the one that fails.
 */
export async function whyNotTogether(
  findings: readonly ChosenFinding[],
  run: RunChanges,
): Promise<string | null> {
  const labels = answerCardMessages.findings;
  const clash = findClash(findings);
  if (clash !== null) {
    return labels.doNotGoTogether(clash[0].title, clash[1].title);
  }
  const orders = findings.length > 1 ? [findings, findings.toReversed()] : [findings];
  for (const ordered of orders) {
    const found = await run(changesTogether(ordered));
    if (found === null) {
      continue;
    }
    const position = positionOfOperation(ordered, found.operationIndex);
    const failed = ordered[position];
    if (failed === undefined) {
      return found.problem;
    }
    // The diagram can have changed since the card was checked.
    const alone = position === 0 ? found : await run(failed.changes);
    if (alone !== null) {
      return labels.doesNotFitAlone(failed.title, alone.problem);
    }
    for (const earlier of ordered.slice(0, position)) {
      if ((await run(changesTogether([earlier, failed]))) !== null) {
        const [first, second] = findings.filter((one) => one === earlier || one === failed);
        return labels.doNotGoTogether(first!.title, second!.title);
      }
    }
    return labels.doesNotGoWithOthers(failed.title);
  }
  return null;
}

/** The finding that has the operation with this place among all; -1 for none. */
function positionOfOperation(
  findings: readonly ChosenFinding[],
  operationIndex: number | null,
): number {
  let end = 0;
  return operationIndex === null
    ? -1
    : findings.findIndex(({ changes }) => operationIndex < (end += changes.operations.length));
}

/**
 * Two findings that run after one another and still do not go together: they give the same field two
 * values, so that only the later one would count, or make the same thing twice.
 */
function findClash(
  findings: readonly ChosenFinding[],
): [first: ChosenFinding, second: ChosenFinding] | null {
  const written = new Map<string, { value: string; finding: ChosenFinding }>();
  for (const finding of findings) {
    const places = finding.changes.operations.flatMap((operation) =>
      writtenPlaces(operation, finding),
    );
    for (const [place, value] of places) {
      const earlier = written.get(place);
      if (earlier && earlier.finding !== finding && earlier.value !== value) {
        return [earlier.finding, finding];
      }
      written.set(place, { value, finding });
    }
  }
  return null;
}

/** What an operation writes, and with which value. What it adds is known by what makes it the same. */
function writtenPlaces(
  operation: Operation,
  { title }: ChosenFinding,
): [place: string, value: string][] {
  const added = (id: string, ...same: unknown[]): [string, string][] => [
    [JSON.stringify([operation.op, ...same]), id],
  ];
  if ("set" in operation) {
    const id = "id" in operation ? operation.id : "";
    return Object.entries(operation.set).map(([field, value]) => [
      JSON.stringify([id, field]),
      JSON.stringify(value),
    ]);
  }
  switch (operation.op) {
    case "table.add": {
      const { id, name, schema_id: schemaId = null } = operation.table;
      return added(id, schemaId, name.toLowerCase());
    }
    case "enum.add": {
      const { id, name, schema_id: schemaId = null } = operation.enum;
      return added(id, schemaId, name.toLowerCase());
    }
    case "column.add":
      return added(operation.column.id, operation.table_id, operation.column.name.toLowerCase());
    case "index.add":
      return added(operation.index.id, operation.table_id, operation.index.parts);
    case "relationship.add":
      return added(
        operation.relationship.id,
        operation.relationship.from,
        operation.relationship.to,
      );
    case "group.set_members":
      return added(JSON.stringify(operation.member_ids), operation.id);
    case "column.move":
    case "index.move":
      return added(String(operation.index), operation.id);
    case "relationship.swap":
      // Two of them would turn it back.
      return added(title, operation.id);
    default:
      return [];
  }
}
