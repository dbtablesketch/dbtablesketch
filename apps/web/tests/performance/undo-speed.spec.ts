// Taking back the delete of every table of a large diagram stays within its budget (RT-05.7;
// `undoDelete` in performance-budgets.json, PF-03.2), alone in the diagram as static mode always is.
// The requests go to the app's own core worker, as the editor sends them, and each is timed in the
// page until its answer. The slowest undo counts; it may be measured once more when it misses.
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";
import { askCore, installCoreRequests } from "./core-requests";

type UndoBudget = {
  tableCount: number;
  milliseconds: number;
  undosPerAttempt: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { undoDelete: UndoBudget }
).undoDelete;

test(`RT-05.7 undoing the delete of ${budget.tableCount} tables takes under ${budget.milliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(installCoreRequests);
  const diagram = generateDiagram(budget.tableCount, {});
  await openDiagramFile(page, diagram);
  const { schema } = JSON.parse(diagram.text) as { schema: { tables: { id: string }[] } };
  const deleteAll = {
    label: "Delete every table",
    merge_key: null,
    ops: [{ op: "objects.delete", ids: schema.tables.map(({ id }) => id) }],
  };

  const attempts: { undos: number[]; redos: number[] }[] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    const undos: number[] = [];
    const redos: number[] = [];
    await askCore(page, "apply", deleteAll);
    for (let turn = 0; turn < budget.undosPerAttempt; turn++) {
      undos.push((await askCore(page, "undo", {})).milliseconds);
      const summary = await askCore(page, "diagram.summary", {});
      expect(summary.result.tables).toBe(budget.tableCount);
      redos.push((await askCore(page, "redo", {})).milliseconds);
    }
    await askCore(page, "undo", {});
    attempts.push({ undos, redos });
    if (Math.max(...undos) <= budget.milliseconds) {
      break;
    }
  }

  const timesText = (times: number[]) => times.map((time) => time.toFixed(0)).join(", ");
  const line = `Undo of deleting ${budget.tableCount} tables: ${attempts
    .map(({ undos, redos }) => `${timesText(undos)} ms, redo ${timesText(redos)} ms`)
    .join("; then ")}`;
  console.log(line);
  await testInfo.attach("undo-delete-milliseconds", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(Math.max(...attempts.at(-1)!.undos), line).toBeLessThanOrEqual(budget.milliseconds);
});
