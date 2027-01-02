// Steps of the people and groups in Manage access (TM-04), shared by the design preview and the
// server build: the online shop in a team, seen by somebody who manages its access.
import { expect, type Page } from "@playwright/test";

import { pressTab } from "./browser-abilities";
import { accessDialog, expectNoAxeViolations } from "./manage-access-pages";

export type LevelName = "view" | "comment" | "edit" | "manage access";

const levelNames: Record<LevelName, string> = {
  view: "Can view",
  comment: "Can comment",
  edit: "Can edit",
  "manage access": "Can manage access",
};

export const accessEntry = (page: Page, name: string) =>
  accessDialog(page).locator(`[data-access-entry="${name}"]`);
export const accessManagers = (page: Page) => accessDialog(page).locator("[data-access-managers]");
export const peopleSearch = (page: Page) =>
  accessDialog(page).getByRole("combobox", { name: "Add people or groups of the team" });
export const searchMatches = (page: Page) =>
  accessDialog(page).getByRole("listbox", { name: "People and groups to add" }).getByRole("option");
/** The level choice, whose name says the level it has now. */
export const levelChoice = (page: Page, name: string, level: LevelName) =>
  accessDialog(page).getByRole("button", { name: `Access for ${name}, can ${level}`, exact: true });
export const removeAccessButton = (page: Page, name: string) =>
  accessDialog(page).getByRole("button", { name: `Remove access for ${name}`, exact: true });

/** Picks a level in the entry's menu. */
export async function chooseLevel(
  page: Page,
  name: string,
  from: LevelName,
  to: LevelName,
): Promise<void> {
  await levelChoice(page, name, from).click();
  await page.getByRole("menuitemradio", { name: levelNames[to], exact: true }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
}

/** Finds somebody of the team by a part of their name or email and adds them at the level. */
export async function addToAccess(
  page: Page,
  searchedText: string,
  name: string,
  level: LevelName,
): Promise<void> {
  const newLevel = accessDialog(page).getByRole("button", {
    name: /^Access for whoever you add, /,
  });
  await newLevel.click();
  await page.getByRole("menuitemradio", { name: levelNames[level], exact: true }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await peopleSearch(page).fill(searchedText);
  await searchMatches(page).filter({ hasText: name }).click();
  await expect(accessEntry(page, name)).toBeVisible();
  await expect(peopleSearch(page)).toHaveValue("");
}

/**
 * TM-04.7: adding, choosing a level and removing without a pointer. The person is not in the list
 * before and not after.
 */
export async function checkPeopleByKeyboard(page: Page, name: string): Promise<void> {
  await peopleSearch(page).focus();
  await page.keyboard.type("example.com");
  await expect(searchMatches(page).first()).toHaveAttribute("aria-selected", "true");
  // Escape clears the search and leaves the dialog open.
  await page.keyboard.press("Escape");
  await expect(searchMatches(page)).toHaveCount(0);
  await expect(accessDialog(page)).toBeVisible();

  await page.keyboard.type(name.toLowerCase());
  await expect(searchMatches(page)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(levelChoice(page, name, "view")).toBeVisible();
  await expect(peopleSearch(page)).toBeFocused();

  await levelChoice(page, name, "view").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Can view" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Can comment" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(levelChoice(page, name, "comment")).toBeFocused();

  await pressTab(page);
  await expect(removeAccessButton(page, name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(accessEntry(page, name)).toHaveCount(0);
  await expect(
    accessDialog(page).getByRole("heading", { name: "People and groups" }),
  ).toBeFocused();
}

/**
 * TM-04.7: axe on the list, the search's matches and a level menu, in one theme: both take too long for
 * one test.
 */
export async function checkPeopleWithAxe(
  page: Page,
  colorScheme: "light" | "dark",
  searchedText: string,
  entry: { name: string; level: LevelName },
): Promise<void> {
  await page.emulateMedia({ colorScheme });
  await expect(accessEntry(page, entry.name)).toBeVisible();
  await expectNoAxeViolations(page, `people and groups (${colorScheme})`);
  await peopleSearch(page).fill(searchedText);
  await expect(searchMatches(page).first()).toBeVisible();
  await expectNoAxeViolations(page, `the matches (${colorScheme})`);
  await peopleSearch(page).fill("");
  await levelChoice(page, entry.name, entry.level).click();
  await expect(page.getByRole("menuitemradio").first()).toBeVisible();
  await expectNoAxeViolations(page, `the level menu (${colorScheme})`, true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await expect(accessDialog(page)).toBeVisible();
}

/** The dialog and its entries fit a phone. */
export async function expectPeopleFitAPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 360, height: 700 });
  const box = await accessDialog(page).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
  const isOverflowing = await accessDialog(page).evaluate(
    (dialog) => dialog.scrollWidth > dialog.clientWidth,
  );
  expect(isOverflowing).toBe(false);
}
