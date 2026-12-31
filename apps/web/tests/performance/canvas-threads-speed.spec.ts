// The pins of canvas threads cost the canvas nothing that is felt (DS-13.6): with 500 of them on 2,000
// tables pan and zoom stay in the budgets of PF-01.4 (`canvas` in performance-budgets.json), on the server
// build against the real binary, as in discussion-badges-speed.spec.ts. A pan may be measured once more
// when it misses.
import type { APIRequestContext, Page } from "@playwright/test";

import { generateDiagram, waitForCanvas, withOptimizedView } from "../e2e/canvas-diagrams";
import { setUpThroughApi } from "../server/account-steps";
import { pins, startCanvasThreadThroughApi } from "../server/canvas-thread-steps";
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
const pinCount = 500;
const connectedPinCount = 200;

const budgetAt = (zoom: number): PanBudget =>
  budgets.budgetsByTableCountAndZoom[tableCount]?.[zoom] ?? {
    longestTaskMilliseconds: budgets.longestTaskMilliseconds,
    droppedFrameShare: budgets.droppedFrameShareByTableCount[tableCount]!,
  };

type LaidOutDiagram = {
  schema: { tables: { id: string }[] };
  layout: { tables: Record<string, { x: number; y: number }> };
};

/** Pins spread evenly over the diagram, some of them on tables and the others free. */
async function startThreads(
  request: APIRequestContext,
  diagramId: string,
  diagramText: string,
): Promise<void> {
  const { schema, layout } = JSON.parse(diagramText) as LaidOutDiagram;
  for (let number = 0; number < pinCount; number += 1) {
    const { id } = schema.tables[Math.floor((number * tableCount) / pinCount)]!;
    const { x, y } = layout.tables[id]!;
    const isConnected = (number * connectedPinCount) % pinCount < connectedPinCount;
    await startCanvasThreadThroughApi(
      request,
      `Question ${number + 1}`,
      isConnected ? { kind: "table", id } : { kind: "diagram" },
      isConnected ? { x: 60, y: 50 } : { x: x + 60, y: y + 50 },
      diagramId,
    );
  }
}

/** Two steps out and back in with the buttons, where pins gather and part. */
const zoomOutAndIn = (page: Page): Promise<FrameReport> =>
  recordWhile(page, async () => {
    for (const buttonName of ["Zoom out", "Zoom out", "Zoom in", "Zoom in"]) {
      await page.getByRole("button", { name: buttonName, exact: true }).click();
      await page.waitForTimeout(400);
    }
  });

for (const zoom of [1, 0.35]) {
  test(`DS-13.6 with ${pinCount} pins on ${tableCount} tables a pan at ${zoom * 100}% stays in the budgets of the canvas`, async ({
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
    await startThreads(page.request, id, text);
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
    await expect(pins(page).first()).toBeVisible();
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
      const shownCount = await pins(page).count();
      console.log(describeReport(`Pan at ${zoom}, ${shownCount} pins in view`, pans.at(-1)!));
    }
    const zoomed = zoom === 1 ? await zoomOutAndIn(page) : null;

    // What the canvas takes without them, to compare.
    await page.getByRole("button", { name: "Show threads", exact: true }).click();
    await expect(pins(page)).toHaveCount(0);
    const panWithout = await panInASquare(page);
    console.log(describeReport(`Pan at ${zoom} without pins`, panWithout));
    const zoomedWithout = zoom === 1 ? await zoomOutAndIn(page) : null;
    await testInfo.attach("canvas-threads-speed", {
      body: JSON.stringify({ pans, zoomed, panWithout, zoomedWithout }, null, 2),
      contentType: "application/json",
    });
    // One request has every pin, whatever came into view.
    expect(discussionRequests).toEqual([`GET /api/diagrams/${id}/discussions/summary`]);
    expect(isWithinBudget(pans.at(-1)!), describeReport("pan", pans.at(-1)!)).toBe(true);
    if (zoomed !== null && zoomedWithout !== null) {
      const line = `${describeReport("Zoom with pins", zoomed)}; ${describeReport("without", zoomedWithout)}`;
      console.log(line);
      // A zoom mounts tables, which has no budget of its own: the pins may add nothing to it.
      expect(zoomed.longestTaskMilliseconds, line).toBeLessThanOrEqual(
        Math.max(budget.longestTaskMilliseconds, zoomedWithout.longestTaskMilliseconds * 1.25),
      );
    }
  });
}
