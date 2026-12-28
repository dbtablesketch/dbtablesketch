// 500 discussions on a diagram of 2,000 tables (DS-03.7) against the real binary: the editor asks for the
// numbers once and for nothing else of discussions before the panel is opened. How fast the canvas stays
// is measured in tests/performance/discussion-badges-speed.spec.ts.
import { generateDiagram, waitForCanvas } from "../e2e/canvas-diagrams";
import { setUpThroughApi } from "./account-steps";
import { badges } from "./discussion-badge-steps";
import { discussionRows, openDiscussionsTab, startDiscussionsOnTables } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const tableCount = 2000;
const discussionCount = 500;

test(`DS-03.7 with ${discussionCount} discussions on ${tableCount} tables one request has every number`, async ({
  page,
}) => {
  test.setTimeout(180_000);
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
  // Panning to other tables asks for nothing more, and only the badges in view are in the page.
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 1500);
  await page.waitForLoadState("networkidle");
  await expect(badges(page).first()).toBeVisible();
  expect(await badges(page).count()).toBeLessThan(discussionCount / 2);
  expect(requests).toEqual([`GET /api/diagrams/${id}/discussions/summary`]);

  await openDiscussionsTab(page);
  await expect(discussionRows(page).first()).toBeVisible();
  expect(requests.length).toBeGreaterThan(1);
});
