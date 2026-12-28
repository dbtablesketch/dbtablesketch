// What the thumbnail (DM-01.6) and the share image (SH-04.2) of a very large diagram cost the page of
// somebody who types alone (#1245), on the server build against the real binary, as in
// live-speed.spec.ts. The static build draws neither.
import type { Page } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { setUpThroughApi } from "../server/account-steps";
import { expect, test } from "../server/server-fixture";
import { setVisibility } from "../server/sharing-steps";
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
  installPictureRecorder,
  type PictureSpan,
  readPictureSpans,
} from "./picture-recorder";

type PictureName = "thumbnail" | "share-image";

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

/**
 * Types in the note of a table until the server has the thumbnail, and then waits for the share image
 * of a public diagram, which is not sent while somebody goes on typing. Answers the long tasks from
 * the first letter until then, and what was done for the pictures.
 */
async function measurePictures(
  page: Page,
  pictures: readonly PictureName[],
): Promise<{ round: TypingRound; spans: PictureSpan[] }> {
  const sent = new Set<string>();
  page.on("response", (response) => {
    const name = new URL(response.url()).pathname.split("/").at(-1)!;
    if (response.request().method() === "PUT" && response.ok()) {
      sent.add(name);
    }
  });
  await putCursorBehind(page, "Note: 'Records of kind 1000");
  // Until the cursor's lines are drawn.
  await page.waitForTimeout(1000);
  await page.evaluate(startTypingRecorder);
  await startTypingStep(page, "typing");
  const typingEndsAt = Date.now() + sendingTimeoutMilliseconds;
  while (!sent.has("thumbnail") && Date.now() < typingEndsAt) {
    await page.keyboard.type(" word", { delay: 40 });
    // The pause after which typing is sent.
    await page.waitForTimeout(700);
  }
  await startTypingStep(page, "after the typing");
  await expect
    .poll(() => pictures.filter((name) => !sent.has(name)), {
      message: "pictures that were not sent",
      timeout: sendingTimeoutMilliseconds,
    })
    .toEqual([]);
  const round = await stopTypingRecorder(page);
  const startedAt = round.steps[0]!.startedAt;
  const spans = await readPictureSpans(page);
  return { round, spans: spans.filter((span) => span.startedAt >= startedAt) };
}

const measurements: { visibility: "private" | "public"; pictures: PictureName[] }[] = [
  { visibility: "private", pictures: ["thumbnail"] },
  { visibility: "public", pictures: ["thumbnail", "share-image"] },
];

for (const { visibility, pictures } of measurements) {
  // Fails on no number yet: the limit comes with the drawing in steps (PF-04.1).
  test(`the longest tasks while the ${pictures.join(" and the ")} of ${budget.manyTablesCount} tables are drawn, for the log`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(480_000);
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
    await openAgain(page, id, budget.manyTablesCount);
    const { round, spans } = await measurePictures(page, pictures);

    console.log(
      `Pictures of a ${visibility} diagram: longest task ${longestTaskOf(round)} ms; tasks over 50 ms: ${describeRound(round)}`,
    );
    console.log(`Their causes: ${describeCauses(spans)}`);
    console.log(`Task by task:\n  ${describeTasks(round, spans).join("\n  ")}`);
    console.log(`Their long frames: ${JSON.stringify(round.longFrames)}`);
    await testInfo.attach(`pictures-${visibility}`, {
      body: JSON.stringify({ round, spans }, null, 2),
      contentType: "application/json",
    });
  });
}
