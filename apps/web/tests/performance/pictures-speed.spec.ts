// Somebody who works alone on a very large diagram never notices that its thumbnail (DM-01.6) and its
// share image (SH-04.2) are made (PF-04.1, #1245): typing in the code and moving a table make no long
// main-thread task meanwhile. On the server build against the real binary, as in live-speed.spec.ts;
// the static build draws neither. May be measured once more, like the other live budgets.
import type { Page, Response } from "@playwright/test";

import { nodePosition, tableNode } from "../e2e/canvas-diagrams";
import { putCursorBehind } from "../e2e/code-mode-pages";
import { expect, test } from "../server/server-fixture";
import { strokeAlong } from "./canvas-speed-pages";
import {
  describeRound,
  longestTaskOf,
  startTypingRecorder,
  startTypingStep,
  stopTypingRecorder,
  type TypingRound,
} from "./code-typing-pages";
import { traceCollections } from "./garbage-collections";
import { budget } from "./live-speed-pages";
import {
  describeCauses,
  describeTasks,
  longestPictureTaskOf,
  type PictureSpan,
  readPictureSpans,
  recordPictures,
} from "./picture-recorder";
import { openForPictures } from "./pictures-speed-pages";

type PictureName = "thumbnail" | "share-image";

/** How long the person works, with pictures drawn at the first change and a minute after it. */
const workingMilliseconds = 60_000;
/** How long the pictures may take until the server has them. */
const sendingTimeoutMilliseconds = 120_000;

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
 * Types and moves a table for a minute, and longer until the server has the thumbnail, and then waits
 * for the share image of a public diagram, which is not sent while somebody goes on. Answers the long
 * tasks from the first letter until then, what was done for the pictures, and the garbage collections
 * in the long tasks, which have no script and may be the browser taking apart what a picture left.
 */
async function measurePictures(
  page: Page,
  pictures: readonly PictureName[],
): Promise<{ round: TypingRound; spans: PictureSpan[]; collections: string[] }> {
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
  const collectionTrace = await traceCollections(page);
  await page.evaluate(startTypingRecorder);
  const startedAt = Date.now();
  let distance = 96;
  while (
    Date.now() - startedAt < workingMilliseconds ||
    (pictures.some((name) => name === "thumbnail" && !sent.has(name)) &&
      Date.now() - startedAt < sendingTimeoutMilliseconds)
  ) {
    await typeInNote(page);
    await dragTable(page, distance);
    distance = -distance;
  }
  await startTypingStep(page, "after the work");
  const workEndedAt = Date.now();
  await expect
    .poll(() => pictures.filter((name) => !sent.has(name)), {
      message: "pictures that were not sent",
      timeout: sendingTimeoutMilliseconds,
    })
    .toEqual([]);
  if (pictures.includes("share-image")) {
    // Of the 60 seconds that one picture may take (PF-04.4), with the 2 seconds of quiet before it.
    const seconds = (Date.now() - workEndedAt) / 1000;
    console.log(`The share image was sent ${seconds.toFixed(1)} s after the work.`);
  }
  const round = await stopTypingRecorder(page);
  page.off("response", keepSent);
  const collections = await collectionTrace.stop(
    round.longTasks.map(({ startedAt: startTime, milliseconds: duration }) => ({
      startTime,
      duration,
    })),
  );
  const firstStepAt = round.steps[0]!.startedAt;
  const spans = await readPictureSpans(page);
  // Also what was still being done for a picture when the first step began.
  const spansOfRound = spans.filter((span) => span.startedAt + span.milliseconds >= firstStepAt);
  return { round, spans: spansOfRound, collections };
}

const measurements: { visibility: "private" | "public"; pictures: PictureName[] }[] = [
  { visibility: "private", pictures: ["thumbnail"] },
  { visibility: "public", pictures: ["thumbnail", "share-image"] },
];

for (const { visibility, pictures } of measurements) {
  test(`PF-04.1 while the ${pictures.join(" and the ")} of ${budget.manyTablesCount} tables are drawn, typing and moving a table meet no main-thread task over ${budget.longestTaskMilliseconds} ms of theirs`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(600_000);
    await recordPictures(page);
    await openForPictures(page, visibility);
    const attempts: Awaited<ReturnType<typeof measurePictures>>[] = [];
    // The editor's own work has budgets of its own (CM-03.6, PF-01.4, RT-02.7).
    const isWithinBudget = ({ round, spans }: (typeof attempts)[number]) =>
      longestPictureTaskOf(round, spans) <= budget.longestTaskMilliseconds;
    while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
      const measured = await measurePictures(page, pictures);
      attempts.push(measured);
      const { round, spans, collections } = measured;
      console.log(
        `Pictures of a ${visibility} diagram: longest task ${longestTaskOf(round)} ms, ${longestPictureTaskOf(round, spans)} ms of the pictures; tasks over 50 ms: ${describeRound(round)}`,
      );
      console.log(`Their causes: ${describeCauses(spans)}`);
      console.log(`Task by task:\n  ${describeTasks(round, spans).join("\n  ")}`);
      console.log(`Their garbage collections:\n  ${collections.join("\n  ")}`);
      console.log(`Their long frames: ${JSON.stringify(round.longFrames)}`);
    }
    await testInfo.attach(`pictures-${visibility}`, {
      body: JSON.stringify(attempts, null, 2),
      contentType: "application/json",
    });
    const last = attempts.at(-1)!;
    expect(
      isWithinBudget(last),
      `Tasks over 50 ms:\n${[...describeTasks(last.round, last.spans), ...last.collections].join("\n")}`,
    ).toBe(true);
  });
}

// Fails nothing: the same work with no picture drawn, which says what the editor's own long tasks are.
test("the longest tasks of the same work without the pictures, for the log", async ({ page }) => {
  test.setTimeout(300_000);
  await recordPictures(page);
  await page.addInitScript(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error("No pictures here."));
  });
  await openForPictures(page, "public");
  const { round, spans, collections } = await measurePictures(page, []);
  console.log(
    `The same work without pictures: longest task ${longestTaskOf(round)} ms; tasks over 50 ms: ${describeRound(round)}\n  ${describeTasks(round, spans).join("\n  ")}`,
  );
  console.log(`Their garbage collections:\n  ${collections.join("\n  ")}`);
  console.log(`Their long frames: ${JSON.stringify(round.longFrames)}`);
});
