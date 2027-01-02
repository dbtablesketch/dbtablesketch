// Finding a discussion again on the server build: on the canvas (DS-02.4), by its link (DS-02.5), and
// under the name its object has now (DS-02.3).
import type { Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import {
  boxOf,
  card,
  emptyCanvasPoint,
  groupRegion,
  header,
  note,
  waitUntilStill,
} from "../e2e/canvas-behavior-pages";
import { readClipboardText } from "../e2e/clipboard-steps";
import { canvasRegion, showView, viewButton } from "../e2e/code-mode-pages";
import { admin } from "./account-steps";
import {
  onlineShopId,
  onlineShopText,
  openOnlineShop,
  openOnlineShopFromServer,
  storeOnlineShop,
} from "./diagram-steps";
import {
  answerField,
  discussedObject,
  discussionRow,
  discussionRows,
  discussionsAddress,
  discussionsPanel,
  discussionsTab,
  messageShown,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { renameTableOnCanvas } from "./live-code-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const goneSentence = "This discussion does not exist anymore.";
const diagramPath = `/d/${onlineShopId}`;
const discussionPath = (threadId: string) => `${diagramPath}?discussion=${threadId}`;

/** Moves the canvas so far that nothing of the diagram is in view. */
async function moveFarAway(page: Page): Promise<void> {
  const point = await emptyCanvasPoint(page);
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(30_000, 0);
  await expect(header(page, "orders")).not.toBeInViewport();
}

/** Expects this in the middle of the canvas, give or take what the preview leaves for its toolbar. */
async function expectInMiddle(page: Page, shown: ReturnType<typeof card>): Promise<void> {
  await expect(shown).toBeInViewport();
  await waitUntilStill(shown);
  const canvasBox = await boxOf(canvasRegion(page));
  const box = await boxOf(shown);
  const middleOf = (area: typeof box) => [area.x + area.width / 2, area.y + area.height / 2];
  const [canvasAcross = 0, canvasDown = 0] = middleOf(canvasBox);
  const [across = 0, down = 0] = middleOf(box);
  expect(Math.abs(across - canvasAcross)).toBeLessThan(80);
  expect(Math.abs(down - canvasDown)).toBeLessThan(80);
}

for (const { anchor, name, find } of [
  {
    anchor: { kind: "table", id: "archived_orders" },
    name: "archived_orders",
    find: (page: Page) => card(page, "archived_orders"),
  },
  {
    anchor: { kind: "group", id: "sales" },
    name: "Sales",
    find: (page: Page) => groupRegion(page, "sales"),
  },
  {
    anchor: { kind: "note", id: "note-review-key" },
    name: "reviews: one review per user and product",
    find: (page: Page) => note(page, "note-review-key"),
  },
] as const) {
  test(`DS-02.4 Show on canvas selects a ${anchor.kind} far outside the view and moves the canvas to it`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openOnlineShopFromServer(page);
    await startDiscussionThroughApi(page.request, "Where is this?", anchor);
    await page.keyboard.press("Shift+1");
    await expect(header(page, "orders")).toBeInViewport();
    await moveFarAway(page);

    await openDiscussionsTab(page);
    await openDiscussion(page, "Where is this?");
    await panelButton(page, "Show on canvas").click();
    await expectInMiddle(page, find(page));
    // The discussion still shows, and a new one is about what is selected now.
    await expect(messageShown(page, "Where is this?")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+Shift+;");
    await expect(newDiscussionField(page)).toBeVisible();
    await expect(discussedObject(page)).toContainText(name);
  });
}

test("DS-02.4 a table of a collapsed group is shown too", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await storeOnlineShop(page);
  // The canvas draws no group collapsed (GR-03.2), but a file can say that one is.
  const collapsed = JSON.parse(onlineShopText) as {
    layout: { groups: Record<string, { collapsed: boolean }> };
  };
  collapsed.layout.groups.supply!.collapsed = true;
  const stored = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: JSON.stringify(collapsed),
    headers: { "Content-Type": "application/json" },
  });
  expect(stored.status()).toBe(200);
  await startDiscussionThroughApi(page.request, "Where is this?", {
    kind: "table",
    id: "suppliers",
  });
  await openOnlineShop(page);
  await page.getByRole("button", { name: "Collapse all groups" }).click();
  await page.keyboard.press("Shift+1");
  await moveFarAway(page);

  await openDiscussionsTab(page);
  await openDiscussion(page, "Where is this?");
  await panelButton(page, "Show on canvas").click();
  await expectInMiddle(page, card(page, "suppliers"));
});

test("DS-02.4 with only the code on the page Show on canvas brings the canvas back first", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await startDiscussionThroughApi(page.request, "Where is this?", {
    kind: "table",
    id: "suppliers",
  });
  await showView(page, "Code");
  await expect(canvasRegion(page)).toHaveCount(0);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Where is this?");
  await panelButton(page, "Show on canvas").click();
  await expect(viewButton(page, "Code")).toHaveAttribute("aria-pressed", "false");
  await expect(card(page, "suppliers")).toBeInViewport();
});

test("DS-02.5 the copied link opens the editor with the discussion, once", async ({
  page,
  server,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  await panelButton(page, "Copy link").click();
  await expect(page.locator("[data-sonner-toast]")).toContainText("Link copied");
  const link = await readClipboardText(page);
  expect(link).toBe(`${server.origin}${discussionPath(threadId)}`);

  await page.goto("/");
  await page.goto(link);
  await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(messageShown(page, "Why two totals?")).toBeVisible();
  await expect(answerField(page)).toBeVisible();
  await expect(panelButton(page, "Back")).toBeFocused();
  // A reload opens the diagram alone.
  await expect(page).toHaveURL(`${server.origin}${diagramPath}`);

  await panelButton(page, "Back").click();
  await expect(discussionRow(page, "Why two totals?").getByRole("button")).toBeFocused();
});

test("DS-02.5 the link opens the discussion also after signing in first", async ({
  page,
  server,
}) => {
  await storeOnlineShop(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);

  await page.goto(discussionPath(threadId));
  await expect(page).toHaveURL(
    `${server.origin}/login?next=${encodeURIComponent(discussionPath(threadId))}`,
  );
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.keyboard.press("Enter");
  await expect(messageShown(page, "Why two totals?")).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}${diagramPath}`);
});

for (const kind of ["deleted", "unknown", "malformed"] as const) {
  test(`DS-02.5 the link to a discussion with ${kind === "malformed" ? "an id that is none" : `a ${kind} id`} opens the diagram and says so`, async ({
    page,
  }) => {
    await storeOnlineShop(page);
    await startDiscussionThroughApi(page.request, "Still here");
    let threadId = kind === "malformed" ? "../../../auth/session" : newObjectId();
    if (kind === "deleted") {
      threadId = await startDiscussionThroughApi(page.request, "Soon gone");
      const deleted = await page.request.delete(`${discussionsAddress}/${threadId}`);
      expect(deleted.ok()).toBe(true);
    }
    const threadRequests: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith(`${discussionsAddress}/`) && !pathname.endsWith("/summary")) {
        threadRequests.push(pathname);
      }
    });

    await page.goto(discussionPath(encodeURIComponent(threadId)));
    await expect(discussionsPanel(page)).toContainText(goneSentence);
    await expect(header(page, "orders")).toBeAttached();
    await expect(answerField(page)).toHaveCount(0);
    if (kind === "malformed") {
      expect(threadRequests).toEqual([]);
    }

    await panelButton(page, "Back").click();
    await expect(discussionRows(page)).toHaveCount(1);
    await expect(discussionRow(page, "Still here")).toBeVisible();
  });
}

test("DS-02.3 a renamed table has its new name in the list and in the open discussion at once", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const anchor = { kind: "table", id: "users" } as const;
  await startDiscussionThroughApi(page.request, "Who is in here?", anchor);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Who is in here?")).toContainText("users");
  await renameTableOnCanvas(page, "users", "people");
  await expect(discussionRow(page, "Who is in here?")).toContainText("people");

  await openDiscussion(page, "Who is in here?");
  await expect(discussedObject(page)).toContainText("people");
  // The table is still selected, and the Inspector open.
  const nameField = page
    .getByRole("tabpanel", { name: "Inspector" })
    .getByRole("textbox", { name: "Name", exact: true });
  await nameField.fill("customers");
  await nameField.press("Tab");
  await expect(discussedObject(page)).toContainText("customers");
});
