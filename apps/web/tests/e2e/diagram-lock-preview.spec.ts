// A locked diagram and a tab that is read-only for itself in the design preview (DM-12): the menu
// items, the two marks beside the save status, `?show=locked`, `?show=read-only` and `&level=view`.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { boxOf, clickHeader } from "./canvas-behavior-pages";
import {
  cannotChange,
  expectCanvasCannotBeEdited,
  expectCodeCannotBeTyped,
  levelBadge,
} from "./read-only-editor-pages";
import { chooseMenuItem, fileMenuButton, saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { drawnTables, historyTab, openHistoryTab, tagButton, versionRow } from "./version-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const topBar = (page: Page) => page.getByRole("banner");
const unlockButton = (page: Page) => topBar(page).getByRole("button", { name: "Unlock diagram" });
const endReadOnlyButton = (page: Page) =>
  topBar(page).getByRole("button", { name: "End read-only" });
const lockMark = (page: Page) => topBar(page).locator("[data-diagram-lock]");
const readOnlyMark = (page: Page) => topBar(page).locator("[data-tab-read-only]");

async function openShop(page: Page, query: string): Promise<void> {
  await page.goto(`${basePath}/d/online-shop${query}`);
  await expect(drawnTables(page).first()).toBeVisible();
}

/** Duplicates the orders table, which only works where the diagram can be changed. */
async function duplicateOrders(page: Page): Promise<void> {
  await clickHeader(page, "orders");
  await page.keyboard.press("ControlOrMeta+d");
}

/** Opens a menu of the menu bar and checks which items can be chosen. */
async function expectFileMenu(
  page: Page,
  expected: { enabled: RegExp[]; disabled: RegExp[] },
): Promise<void> {
  await fileMenuButton(page).click();
  for (const name of expected.enabled) {
    await expect(page.getByRole("menuitem", { name })).not.toHaveAttribute("aria-disabled", "true");
  }
  for (const name of expected.disabled) {
    await expect(page.getByRole("menuitem", { name })).toHaveAttribute("aria-disabled", "true");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

const states = [
  { show: "locked", reason: "This diagram is locked.", endButton: unlockButton, words: "Locked" },
  {
    show: "read-only",
    reason: "This tab is read-only.",
    endButton: endReadOnlyButton,
    words: "Read-only",
  },
] as const;

for (const { show, reason, endButton, words } of states) {
  test(`DM-12.3 DM-12.9 the preview with ?show=${show} is looked at until its mark is clicked`, async ({
    page,
  }) => {
    await openShop(page, `?show=${show}`);
    await expect(endButton(page)).toHaveText(words);
    await expectCanvasCannotBeEdited(page);
    await expectCodeCannotBeTyped(page);
    await expectFileMenu(page, {
      enabled: [/^Export/, /^Make a copy/, /^Tag a version/, /^Version history/],
      disabled: [/^Save(?! as| to)/, /^Import/, /^Diagram settings/],
    });

    const tableCount = await drawnTables(page).count();
    await endButton(page).click();
    await expect(endButton(page)).toHaveCount(0);
    // The button is gone, and the top bar has the focus in its place.
    await expect(topBar(page)).toBeFocused();
    await duplicateOrders(page);
    await expect(drawnTables(page)).toHaveCount(tableCount + 1);
  });

  test(`DM-12.3 DM-12.9 History with ?show=${show} says why, tags and does not restore`, async ({
    page,
  }) => {
    await openShop(page, `?show=${show}`);
    await openHistoryTab(page);
    await expect(historyTab(page).locator("[data-history-read-only]")).toHaveText(reason);
    await expect(tagButton(page)).toBeEnabled();
    await versionRow(page, "First draft").press("Shift+F10");
    await expect(page.getByRole("menuitem", { name: "Restore" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test(`DM-12.3 DM-12.9 ?show=${show} has no axe violations in either theme`, async ({ page }) => {
    await openShop(page, `?show=${show}`);
    await expect(endButton(page)).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, `the preview with ?show=${show}`);
  });
}

test("DM-12.1 DM-12.4 File > Lock diagram saves at once, and undo waits until it is unlocked", async ({
  page,
}) => {
  await openShop(page, "");
  await expect(lockMark(page)).toHaveCount(0);
  const tableCount = await drawnTables(page).count();
  await duplicateOrders(page);
  await expect(drawnTables(page)).toHaveCount(tableCount + 1);

  await chooseMenuItem(page, "File", /^Lock diagram/);
  await expect(unlockButton(page)).toBeVisible();
  await expect(saveStatus(page)).toContainText(/^saved/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(drawnTables(page)).toHaveCount(tableCount + 1);

  await chooseMenuItem(page, "File", /^Unlock diagram/);
  await expect(lockMark(page)).toHaveCount(0);
  await expect(saveStatus(page)).toContainText(/^saved/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(drawnTables(page)).toHaveCount(tableCount);
});

test("DM-12.9 View > Read-only is checked while it is on, and each mark ends its own", async ({
  page,
}) => {
  await openShop(page, "?show=locked");
  const viewMenuButton = page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" });
  const readOnlyItem = page.getByRole("menuitemcheckbox", { name: "Read-only" });
  await viewMenuButton.click();
  await expect(readOnlyItem).not.toBeChecked();
  await readOnlyItem.click();
  // A switch leaves the menu open, as Autosave does.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
  await expect(lockMark(page)).toBeVisible();

  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
  await viewMenuButton.click();
  await expect(readOnlyItem).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await endReadOnlyButton(page).click();
  await expect(readOnlyMark(page)).toHaveCount(0);

  await openShop(page, "?show=read-only");
  await expect(readOnlyMark(page)).toBeVisible();
  await openShop(page, "");
  await expect(readOnlyMark(page)).toHaveCount(0);
});

test("DM-12.5 with &level=view the lock is no button and the menus have neither item", async ({
  page,
}) => {
  await openShop(page, "?show=locked&level=view");
  await expect(levelBadge(page)).toContainText("View only");
  await expect(lockMark(page)).toContainText("Locked");
  await expect(lockMark(page)).toContainText("This diagram is locked.");
  await expect(unlockButton(page)).toHaveCount(0);
  await fileMenuButton(page).click();
  await expect(page.getByRole("menuitem", { name: /^Diagram settings/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^(Lock|Unlock) diagram/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await openHistoryTab(page);
  await expect(historyTab(page).locator("[data-history-read-only]")).toHaveText(cannotChange);
  await expect(tagButton(page)).toBeDisabled();
});

for (const query of ["?show=locked", "?show=read-only", "?show=locked&level=view"]) {
  test(`DM-12.3 DM-12.9 nothing in the top bar overlaps with ${query}`, async ({ page }) => {
    await openShop(page, query);
    if (query.includes("level")) {
      await expect(levelBadge(page)).toBeVisible();
    }
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [1280, 1024, 640, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await expect
          .poll(() => overlapsInTopBar(page), { message: `${width} pixels, ${colorScheme}` })
          .toEqual([]);
        for (const mark of await topBar(page)
          .locator("[data-diagram-lock], [data-tab-read-only], [data-level-badge]")
          .all()) {
          const box = await boxOf(mark);
          expect(box.width).toBeGreaterThanOrEqual(24);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
      }
    }
  });
}

/** What of the top bar begins before its neighbor on the left has ended. */
function overlapsInTopBar(page: Page): Promise<string[]> {
  return topBar(page).evaluate((bar) => {
    const parts = [
      ...bar.querySelectorAll(
        "a, button, h1, [data-testid=saved-state], [data-level-badge], span[data-diagram-lock]",
      ),
    ]
      .map((part) => ({
        name: part.getAttribute("aria-label") ?? part.textContent.trim(),
        box: part.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width > 0)
      .sort((first, second) => first.box.left - second.box.left);
    return parts.flatMap((part, index) => {
      const next = parts[index + 1];
      const end = next === undefined ? bar.getBoundingClientRect().right : next.box.left;
      return part.box.right > end + 1 ? [`${part.name} over ${next?.name ?? "the edge"}`] : [];
    });
  });
}
