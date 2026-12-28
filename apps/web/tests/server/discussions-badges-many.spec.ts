// Many discussions on many tables (DS-03.7) against the real binary: the editor asks for the numbers once
// and for nothing else of discussions before the panel is opened. The 500 on 2,000 tables, and how fast
// the canvas stays with them, are in tests/performance/discussion-badges-speed.spec.ts: the debug binary
// here reads the whole diagram for each discussion that is started, which takes minutes for those.
import { emptyCanvasPoint } from "../e2e/canvas-behavior-pages";
import { generateDiagram, waitForCanvas } from "../e2e/canvas-diagrams";
import { setUpThroughApi } from "./account-steps";
import { badges, zoomTo } from "./discussion-badge-steps";
import { discussionRows, openDiscussionsTab, startDiscussionsOnTables } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const tableCount = 500;
const discussionCount = 125;

test(`DS-03.7 with ${discussionCount} discussions on ${tableCount} tables one request has every number`, async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setUpThroughApi(page.request);
  const { id, text } = generateDiagram(tableCount);
  const created = await page.request.post("/api/diagrams", {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await startDiscussionsOnTables(page.request, id, text, discussionCount);

  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && pathname.includes("/discussions")) {
      requests.push(`${request.method()} ${pathname}`);
    }
  });
  await page.goto(`/d/${id}`);
  await waitForCanvas(page);
  await expect(badges(page).first()).toBeVisible();
  // It opens with nearly every table in view.
  await zoomTo(page, 50);
  // Panning to other tables asks for nothing more, and only the badges in view are in the page.
  const place = await emptyCanvasPoint(page);
  await page.mouse.move(place.x, place.y);
  await page.mouse.down();
  await page.mouse.move(place.x + 300, place.y + 200, { steps: 5 });
  await page.mouse.up();
  await page.waitForLoadState("networkidle");
  await expect(badges(page).first()).toBeVisible();
  expect(await badges(page).count()).toBeLessThan(discussionCount / 2);
  expect(requests).toEqual([`GET /api/diagrams/${id}/discussions/summary`]);

  await openDiscussionsTab(page);
  await expect(discussionRows(page).first()).toBeVisible();
  expect(requests.length).toBeGreaterThan(1);
});
