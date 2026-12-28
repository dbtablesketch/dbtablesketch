// Somebody who works alone on a very large diagram never notices that its thumbnail (DM-01.6) and its
// share image (SH-04.2) are made (PF-04.1, #1245): typing in the code and moving a table make no long
// main-thread task meanwhile. On the server build against the real binary, as in live-speed.spec.ts;
// the static build draws neither. May be measured once more, like the other live budgets.
import type { Page, Response } from "@playwright/test";

import { generateDiagram, nodePosition, tableNode } from "../e2e/canvas-diagrams";
import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { setUpThroughApi } from "../server/account-steps";
import { expect, test } from "../server/server-fixture";
import { setVisibility } from "../server/sharing-steps";
import { saveViewAt, strokeAlong, type TraceEvent } from "./canvas-speed-pages";
import {
  describeRound,
  longestTaskOf,
  startTypingRecorder,
  startTypingStep,
  stopTypingRecorder,
  type TypingRound,
} from "./code-typing-pages";
import { budget, openLargeText } from "./live-speed-pages";
import {
  describeCauses,
  describeTasks,
  describeTracedTasks,
  installPictureRecorder,
  type PictureSpan,
  readPictureSpans,
} from "./picture-recorder";

type PictureName = "thumbnail" | "share-image";

/** How long the person works, with pictures drawn at the first change and a minute after it. */
const workingMilliseconds = 60_000;
/** How long the pictures may take until the server has them. */
const sendingTimeoutMilliseconds = 120_000;

/** Opens the stored text again, so that the next change is the first one and is drawn at once. */
async function openAgain(page: Page, diagramId: string, tableCount: number): Promise<void> {
  // The connection of the page before is gone by then: nobody else is here.
  await page.goto("about:blank");
  await page.waitForTimeout(1000);
  await page.goto(`/d/${diagramId}`);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableCount + 1} tables`, {
    timeout: 60_000,
  });
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  // The first reading of the text ends before the measurement.
  await page.waitForTimeout(3000);
}

/** Types two words in the note of the table, with the pause after which each is sent. */
async function typeInNote(page: Page): Promise<void> {
  await startTypingStep(page, "typing");
  await putCursorBehind(page, "Note: 'Records of kind 1000");
  for (let word = 0; word < 2; word++) {
    await page.keyboard.type(" word", { delay: 40 });
    await page.waitForTimeout(700);
  }
}

/** Drags the table to the right or back by its header, as a hand does. */
async function dragTable(page: Page, distance: number): Promise<void> {
  await startTypingStep(page, "moving the table");
  const table = tableNode(page, "table_1000");
  const before = await nodePosition(table);
  const name = (await table.getByTestId("table-name").boundingBox())!;
  const pointer = { x: name.x + name.width / 2, y: name.y + name.height / 2 };
  await strokeAlong(page, pointer, { x: distance, y: 0 }, 1000);
  await page.waitForTimeout(700);
  expect((await nodePosition(table)).x, "where the table is").not.toBe(before.x);
}

/**
 * Types and moves a table for this long, and longer until the server has the thumbnail, and then waits
 * for the share image of a public diagram, which is not sent while somebody goes on. Answers the long
 * tasks from the first letter until then, and what was done for the pictures.
 */
async function measurePictures(
  page: Page,
  pictures: readonly PictureName[],
  milliseconds = workingMilliseconds,
): Promise<{ round: TypingRound; spans: PictureSpan[] }> {
  const sent = new Set<string>();
  const keepSent = (response: Response) => {
    const name = new URL(response.url()).pathname.split("/").at(-1)!;
    if (response.request().method() === "PUT" && response.ok()) {
      sent.add(name);
    }
  };
  page.on("response", keepSent);
  // The canvas goes to the table, whose lines and neighbors are drawn before the measurement.
  await putCursorBehind(page, "Note: 'Records of kind 1000");
  await expect(tableNode(page, "table_1000")).toBeVisible();
  await page.waitForTimeout(5000);
  await page.evaluate(startTypingRecorder);
  const startedAt = Date.now();
  let distance = 96;
  while (
    Date.now() - startedAt < milliseconds ||
    (!sent.has("thumbnail") && Date.now() - startedAt < sendingTimeoutMilliseconds)
  ) {
    await typeInNote(page);
    await dragTable(page, distance);
    distance = -distance;
  }
  await startTypingStep(page, "after the work");
  await expect
    .poll(() => pictures.filter((name) => !sent.has(name)), {
      message: "pictures that were not sent",
      timeout: sendingTimeoutMilliseconds,
    })
    .toEqual([]);
  const round = await stopTypingRecorder(page);
  page.off("response", keepSent);
  const firstStepAt = round.steps[0]!.startedAt;
  const spans = await readPictureSpans(page);
  return { round, spans: spans.filter((span) => span.startedAt >= firstStepAt) };
}

/** Opens the large text in a diagram that nobody else has open, with its first change still to come. */
async function openForPictures(page: Page, visibility: "private" | "public"): Promise<void> {
  await page.addInitScript(installPictureRecorder);
  await setUpThroughApi(page.request);
  const { id, text } = generateDiagram(1, {});
  const created = await page.request.post("/api/diagrams", {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openLargeText(page, id, budget.manyTablesCount);
  if (visibility === "public") {
    await setVisibility(page.request, "public", id);
  }
  // At a zoom where the table can be taken by its header.
  await saveViewAt(page, id, budget.manyTablesCount, 1);
  await openAgain(page, id, budget.manyTablesCount);
}

const measurements: { visibility: "private" | "public"; pictures: PictureName[] }[] = [
  { visibility: "private", pictures: ["thumbnail"] },
  { visibility: "public", pictures: ["thumbnail", "share-image"] },
];

for (const { visibility, pictures } of measurements) {
  test(`PF-04.1 while the ${pictures.join(" and the ")} of ${budget.manyTablesCount} tables are drawn, typing and moving a table make no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(600_000);
    await openForPictures(page, visibility);
    const attempts: Awaited<ReturnType<typeof measurePictures>>[] = [];
    const isWithinBudget = ({ round }: (typeof attempts)[number]) =>
      longestTaskOf(round) <= budget.longestTaskMilliseconds;
    while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
      const measured = await measurePictures(page, pictures);
      attempts.push(measured);
      const { round, spans } = measured;
      console.log(
        `Pictures of a ${visibility} diagram: longest task ${longestTaskOf(round)} ms; tasks over 50 ms: ${describeRound(round)}`,
      );
      console.log(`Their causes: ${describeCauses(spans)}`);
      console.log(`Task by task:\n  ${describeTasks(round, spans).join("\n  ")}`);
      console.log(`Their long frames: ${JSON.stringify(round.longFrames)}`);
    }
    await testInfo.attach(`pictures-${visibility}`, {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    const last = attempts.at(-1)!;
    expect(
      isWithinBudget(last),
      `Tasks over 50 ms:\n${describeTasks(last.round, last.spans).join("\n")}`,
    ).toBe(true);
  });
}

// Fails nothing: a trace slows the page down, and names what its own timings cannot see.
test("what the browser does in the long tasks while the pictures are drawn, for the log", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  await openForPictures(page, "public");
  await browser.startTracing(page, {
    categories: [
      "blink.user_timing",
      "devtools.timeline",
      "disabled-by-default-devtools.timeline",
      "disabled-by-default-v8.gc",
      "blink_gc",
    ],
  });
  await measurePictures(page, ["thumbnail", "share-image"], 20_000);
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
    traceEvents: TraceEvent[];
  };
  console.log(
    `Traced tasks over 40 ms with the pictures:\n  ${describeTracedTasks(traceEvents).join("\n  ")}`,
  );
});
