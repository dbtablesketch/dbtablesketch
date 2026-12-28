// The discussion badges on the design preview's canvas (DS-03, `?show=discussion-badges`), with the
// numbers of a pretend server in the page.
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import {
  boxOf,
  card,
  groupHeader,
  note,
  selectGroup,
  selectedTables,
  waitUntilStill,
} from "../e2e/canvas-behavior-pages";
import { withOptimizedView } from "../e2e/canvas-diagrams";
import { setUpThroughApi } from "./account-steps";
import {
  discussionRows,
  discussionsPanel,
  messagesShown,
  openDiscussion,
  panelButton,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

const badges = (page: Page): Locator => page.locator("[data-discussion-badge]");
const badgeOf = (page: Page, objectId: string): Locator =>
  page.locator(`[data-discussion-badge="${objectId}"]`);
const canvas = (page: Page): Locator => page.locator('[data-editor-region="canvas"]');
const zoomLevel = (page: Page): Locator => page.locator("[data-zoom-level]");

async function openPreview(page: Page, search = "?show=discussion-badges"): Promise<void> {
  await page.goto(`/draw/d/online-shop${search}`);
  await expect(card(page, "orders")).toBeVisible();
}

/** Sets the zoom with the buttons, whose steps are 100, 90, 75, 67, 50, 33, 25 and 10%. */
async function zoomTo(page: Page, percent: number): Promise<void> {
  await page.keyboard.press("ControlOrMeta+0");
  await expect(zoomLevel(page)).toContainText("100%");
  for (let press = 0; press < 12; press += 1) {
    if ((await zoomLevel(page).textContent())?.trim().startsWith(`${percent}%`)) {
      break;
    }
    await page.getByRole("button", { name: "Zoom out" }).click();
  }
  await expect(zoomLevel(page)).toContainText(`${percent}%`);
  await waitUntilStill(card(page, "orders"));
}

type Box = { x: number; y: number; width: number; height: number };
const areMeeting = (first: Box, second: Box) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

/** The badges and what they must not cover, as they are on the screen. */
async function expectNothingCovered(page: Page, where: string): Promise<void> {
  const [badgeBoxes, otherBoxes] = await page.evaluate(() => {
    const boxesOf = (selector: string) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { what: `${selector} ${element.textContent?.trim() ?? ""}`, x, y, width, height };
      });
    return [
      boxesOf("[data-discussion-badge]"),
      [
        "[data-testid=table-name]",
        "[data-key-icon]",
        "[data-column-name]",
        "[data-connection-handle]",
        "[data-issue-badge]",
        "[data-group-name]",
        "[data-note-node]",
        "[data-note-resize]",
        "[data-note-controls]",
        "[data-group-controls]",
        "[data-other-selection-names] > span",
      ].flatMap(boxesOf),
    ] as const;
  });
  expect(badgeBoxes.length, where).toBeGreaterThan(0);
  const covered = badgeBoxes.flatMap((badge) =>
    otherBoxes.filter((other) => areMeeting(badge, other)).map((other) => [badge.what, other.what]),
  );
  expect(covered, where).toEqual([]);
}

test("DS-03.1 DS-03.2 tables, groups and notes have badges with their numbers and names", async ({
  page,
}) => {
  await openPreview(page);
  const names: [objectId: string, shownText: string, name: string][] = [
    ["orders", "3", "orders, 3 open discussions, 1 unread"],
    ["products", "1", "products, 1 open discussion"],
    ["shipments", "99+", "shipments, 104 open discussions"],
    ["catalog", "1", "Catalog, 1 open discussion"],
    ["sales", "2", "Sales, 2 open discussions, 2 unread"],
  ];
  for (const [objectId, shownText, name] of names) {
    await expect(badgeOf(page, objectId)).toHaveText(shownText);
    await expect(badgeOf(page, objectId)).toHaveAccessibleName(name);
  }
  await expect(badgeOf(page, "note-review-key")).toHaveAccessibleName(/, 1 open discussion$/);
  await expect(badgeOf(page, "note-two-lines")).toHaveAccessibleName(
    /, 2 open discussions, 1 unread$/,
  );
  // The deleted table and the whole diagram have none.
  await expect(badges(page)).toHaveCount(7);
  await expect(badges(page).locator("[data-unread-dot]")).toHaveCount(3);
});

test("DS-03.3 there are badges only where columns' names are drawn", async ({ page }) => {
  await withOptimizedView(page);
  await openPreview(page);
  for (const [percent, areBadgesDrawn] of [
    [100, true],
    [50, true],
    [33, true],
    [25, true],
    [10, false],
  ] as const) {
    await zoomTo(page, percent);
    const columnNames = card(page, "orders").locator("[data-column-name]");
    if (areBadgesDrawn) {
      await expect(columnNames.first()).toBeAttached();
      await expect(badges(page).first(), `at ${percent}%`).toBeVisible();
      await expectNothingCovered(page, `at ${percent}%`);
    } else {
      await expect(columnNames).toHaveCount(0);
      await expect(badges(page), `at ${percent}%`).toHaveCount(0);
    }
  }
});

test("DS-03.3 a collapsed table has no badge until it is expanded", async ({ page }) => {
  await openPreview(page);
  const toggle = card(page, "orders").locator("[data-collapse-toggle]");
  await toggle.dispatchEvent("click");
  await expect(card(page, "orders").locator("[data-collapsed-count]")).toBeVisible();
  await expect(badgeOf(page, "orders")).toHaveCount(0);
  await toggle.dispatchEvent("click");
  await expect(badgeOf(page, "orders")).toBeVisible();
});

test("DS-03.3 with the badges hidden the canvas is the same picture as without discussions", async ({
  page,
}) => {
  const pictures: Record<string, PNG[]> = { "?show=discussion-badges": [], "": [] };
  for (const [search, picturesHere] of Object.entries(pictures)) {
    await openPreview(page, search);
    if (search !== "") {
      await expect(badges(page).first()).toBeVisible();
      await page.addStyleTag({
        content: "[data-discussion-badge] { visibility: hidden !important; }",
      });
    }
    for (const percent of [100, 50, 25]) {
      await zoomTo(page, percent);
      await page.mouse.move(0, 0);
      picturesHere.push(PNG.sync.read(await canvas(page).screenshot({ animations: "disabled" })));
    }
  }
  const [withBadges, without] = Object.values(pictures) as [PNG[], PNG[]];
  for (const [index, picture] of withBadges.entries()) {
    const { width, height } = picture;
    const other = without[index]!;
    expect([other.width, other.height]).toEqual([width, height]);
    const differentPixels = pixelmatch(picture.data, other.data, undefined, width, height, {
      threshold: 0.1,
    });
    expect(differentPixels, `picture ${index + 1}`).toBe(0);
  }
});

test("DS-03.3 a badge makes room for the tools of a selected group and note", async ({ page }) => {
  await openPreview(page);
  await selectGroup(page, "sales");
  await expect(page.locator('[data-group-controls="sales"]').first()).toBeVisible();
  await expectNothingCovered(page, "with a selected group");
  await note(page, "note-two-lines").focus();
  await page.keyboard.press("Space");
  await expect(page.locator('[data-note-controls="note-two-lines"]').first()).toBeVisible();
  await expectNothingCovered(page, "with a selected note");
});

test("DS-03.3 badges and the names of other people do not cover each other", async ({ page }) => {
  await openPreview(page, "?show=discussion-badges&people&still");
  await expect(page.locator('[data-other-selection-names="orders"]')).toBeVisible();
  await expect(badgeOf(page, "orders")).toBeVisible();
  for (const percent of [100, 50, 33, 25]) {
    await zoomTo(page, percent);
    await expectNothingCovered(page, `with other people at ${percent}%`);
  }
});

test("DS-03.2 a click on a badge opens its object's discussions, selects nothing and drags nothing", async ({
  page,
}) => {
  await openPreview(page);
  const badge = badgeOf(page, "orders");
  const tableBefore = await boxOf(card(page, "orders"));
  const badgeBox = await boxOf(badge);
  await page.mouse.move(badgeBox.x + 6, badgeBox.y + 6);
  await page.mouse.down();
  await page.mouse.move(badgeBox.x + 10, badgeBox.y + 9, { steps: 4 });
  await page.mouse.up();
  await expect(discussionRows(page)).toHaveCount(3);
  await expect(card(page, "orders")).toHaveAttribute("aria-pressed", "false");
  await expect(selectedTables(page)).toHaveCount(0);
  const tableAfter = await boxOf(card(page, "orders"));
  expect([tableAfter.width, tableAfter.height]).toEqual([tableBefore.width, tableBefore.height]);

  await panelButton(page, "All discussions").click();
  await expect(discussionRows(page).filter({ hasText: "products" })).toHaveCount(1);
});

test("DS-03.1 DS-03.4 reading and resolving a discussion change its badge", async ({ page }) => {
  await openPreview(page);
  await badgeOf(page, "orders").focus();
  await page.keyboard.press("Enter");
  await openDiscussion(page, "The order total");
  await expect(messagesShown(page).last()).toBeInViewport();
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 3 open discussions");
  await panelButton(page, "Resolve").click();
  await expect(discussionsPanel(page)).toContainText("Resolved by Ada Admin");
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 2 open discussions");
});

test("DS-03.2 with Tab a badge comes right after its object, both ways", async ({ page }) => {
  await openPreview(page);
  // `orders` has two comment icons of its own, and `order_items` follows it.
  await card(page, "orders").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(badges(page).and(page.locator(":focus"))).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(badgeOf(page, "orders")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(card(page, "order_items")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(badgeOf(page, "orders")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(card(page, "orders").locator(":focus")).toHaveCount(1);

  await groupHeader(page, "sales").focus();
  await page.keyboard.press("Tab");
  await expect(badgeOf(page, "sales")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(groupHeader(page, "catalog")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(badgeOf(page, "sales")).toBeFocused();

  await note(page, "note-review-key").focus();
  await page.keyboard.press("Tab");
  await expect(badgeOf(page, "note-review-key")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(note(page, "note-two-lines")).toBeFocused();
});

test("DS-08.3 there are no badges while presenting", async ({ page }) => {
  await openPreview(page);
  await expect(badges(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(badges(page)).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-03.2 axe finds nothing on the canvas with badges in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openPreview(page);
    await expect(badges(page)).toHaveCount(7);
    const { violations } = await new AxeBuilder({ page })
      .include('[data-editor-region="canvas"]')
      .analyze();
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  });
}
