// Discussion badges cost the canvas nothing that is felt (DS-03.7): with 500 discussions on 2,000 tables
// pan and zoom stay in the budgets of PF-01.4 (`canvas` in performance-budgets.json), on the server
// build against the real binary, as in live-speed.spec.ts. A pan may be measured once more when it misses.
import type { Page } from "@playwright/test";

import { generateDiagram, waitForCanvas, withOptimizedView } from "../e2e/canvas-diagrams";
import { setUpThroughApi } from "../server/account-steps";
import { badges, badgesShortcut } from "../server/discussion-badge-steps";
import { startDiscussionsOnTables } from "../server/discussion-steps";
import { expect, test } from "../server/server-fixture";
import {
  budgets,
  type FrameReport,
  installFrameRecorder,
  measureRefresh,
  type PanBudget,
  panInASquare,
  saveViewAt,
} from "./canvas-speed-pages";
import { describeReport, recordWhile } from "./live-speed-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const tableCount = 2000;
const discussionCount = 500;

const budgetAt = (zoom: number): PanBudget =>
  budgets.budgetsByTableCountAndZoom[tableCount]?.[zoom] ?? {
    longestTaskMilliseconds: budgets.longestTaskMilliseconds,
    droppedFrameShare: budgets.droppedFrameShareByTableCount[tableCount]!,
  };

/** Two steps out and back in with the buttons, at a level that draws every column. */
const zoomOutAndIn = (page: Page): Promise<FrameReport> =>
  recordWhile(page, async () => {
    for (const buttonName of ["Zoom out", "Zoom out", "Zoom in", "Zoom in"]) {
      await page.getByRole("button", { name: buttonName, exact: true }).click();
      await page.waitForTimeout(400);
    }
  });

for (const zoom of [1, 0.35]) {
  test(`DS-03.7 with ${discussionCount} discussions on ${tableCount} tables a pan at ${zoom * 100}% stays in the budgets of the canvas`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(240_000);
    await setUpThroughApi(page.request);
    const { id, text } = generateDiagram(tableCount);
    const created = await page.request.post("/api/diagrams", {
      data: text,
      headers: { "Content-Type": "application/json" },
    });
    expect(created.status()).toBe(201);
    await startDiscussionsOnTables(page.request, id, text, discussionCount);
    const discussionRequests: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/api/") && pathname.includes("/discussions")) {
        discussionRequests.push(`${request.method()} ${pathname}`);
      }
    });
    await page.addInitScript(installFrameRecorder);
    await withOptimizedView(page);
    await saveViewAt(page, id, tableCount, zoom);
    await page.goto(`/d/${id}`);
    await waitForCanvas(page);
    await expect(badges(page).first()).toBeVisible();
    await page.getByRole("button", { name: "Pan", exact: true }).click();
    await page.waitForTimeout(800);
    await measureRefresh(page);

    const budget = budgetAt(zoom);
    const isWithinBudget = (report: FrameReport) =>
      report.longestTaskMilliseconds <= budget.longestTaskMilliseconds &&
      report.droppedFrameShare <= budget.droppedFrameShare;
    const pans: FrameReport[] = [];
    while (pans.length < budgets.attemptsPerScenario && !pans.some(isWithinBudget)) {
      pans.push(await panInASquare(page));
      const badgeCount = await badges(page).count();
      console.log(describeReport(`Pan at ${zoom}, ${badgeCount} badges in view`, pans.at(-1)!));
    }
    const zoomed = zoom === 1 ? await zoomOutAndIn(page) : null;

    // What the canvas takes without them, to compare.
    await page.keyboard.press(badgesShortcut);
    await expect(badges(page)).toHaveCount(0);
    const panWithout = await panInASquare(page);
    console.log(describeReport(`Pan at ${zoom} without badges`, panWithout));
    const zoomedWithout = zoom === 1 ? await zoomOutAndIn(page) : null;
    await testInfo.attach("discussion-badges-speed", {
      body: JSON.stringify({ pans, zoomed, panWithout, zoomedWithout }, null, 2),
      contentType: "application/json",
    });
    // One request has every number, whatever came into view.
    expect(discussionRequests).toEqual([`GET /api/diagrams/${id}/discussions/summary`]);
    expect(isWithinBudget(pans.at(-1)!), describeReport("pan", pans.at(-1)!)).toBe(true);
    if (zoomed !== null && zoomedWithout !== null) {
      const line = `${describeReport("Zoom with badges", zoomed)}; ${describeReport("without", zoomedWithout)}`;
      console.log(line);
      // A zoom mounts tables, which has no budget of its own: the badges may add nothing to it.
      expect(zoomed.longestTaskMilliseconds, line).toBeLessThanOrEqual(
        Math.max(budget.longestTaskMilliseconds, zoomedWithout.longestTaskMilliseconds * 1.25),
      );
    }
  });
}
