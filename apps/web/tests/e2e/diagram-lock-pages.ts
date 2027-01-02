// Steps of the tests of a locked diagram (DM-12), shared by the design preview, the static build and
// a server's playground.
import { expect, type Page } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import { blogId, renameDiagram } from "./diagram-files";
import { chooseMenuItem, fileMenuButton, saveStatus } from "./saving-editor-pages";

export const topBar = (page: Page) => page.getByRole("banner");
export const unlockButton = (page: Page) =>
  topBar(page).getByRole("button", { name: "Locked. Unlock diagram", exact: true });
export const endReadOnlyButton = (page: Page) =>
  topBar(page).getByRole("button", { name: "End read-only", exact: true });
export const lockMark = (page: Page) => topBar(page).locator("[data-diagram-lock]");
export const readOnlyMark = (page: Page) => topBar(page).locator("[data-tab-read-only]");
export const diagramIsLocked = "This diagram is locked.";

export const lockDiagram = (page: Page) => chooseMenuItem(page, "File", /^Lock diagram/);

export const viewMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" });
export const readOnlyItem = (page: Page) =>
  page.getByRole("menuitemcheckbox", { name: "Read-only" });

/** View > Read-only; a switch leaves the menu open, as Autosave does, so Escape closes it. */
export async function switchTabReadOnly(page: Page): Promise<void> {
  await viewMenuButton(page).click();
  await readOnlyItem(page).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Opens the File menu and checks which items can be chosen. */
export async function expectFileMenu(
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

/** What of a document's text the lock tests look at. */
export function lockedAndNamed(documentText: string | null): { isLocked: boolean; name: string } {
  const document = JSON.parse(documentText ?? "null") as {
    name: string;
    settings: { locked: boolean };
  };
  return { isLocked: document.settings.locked, name: document.name };
}

/**
 * Locks the blog, saved in the browser and open with Autosave off, with a change that was not saved
 * yet, reloads, and unlocks it with one click: each time the browser holds what is on the screen, and
 * nothing is offered back (DM-12.1, DM-12.3).
 */
export async function lockAndReload(page: Page, diagrams = staticBuildDiagrams): Promise<void> {
  const stored = async () => lockedAndNamed(await readSavedDocumentText(page, blogId, diagrams));
  await renameDiagram(page, "Company blog");
  await expect(saveStatus(page)).toContainText("unsaved changes");

  await lockDiagram(page);
  await expect(unlockButton(page)).toHaveText("Locked");
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  expect(await stored()).toEqual({ isLocked: true, name: "Company blog" });

  await page.reload();
  await expect(unlockButton(page)).toBeVisible();
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText(/^saved/);

  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await expect.poll(stored).toEqual({ isLocked: false, name: "Company blog" });
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await expect(lockMark(page)).toHaveCount(0);
  await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
}

/**
 * Opens the list with the locked blog, once the lock is stored: Rename is off, and the keyboard reaches
 * it with the reason.
 */
export async function expectRenameIsOff(page: Page, diagrams = staticBuildDiagrams): Promise<void> {
  await expect
    .poll(async () => lockedAndNamed(await readSavedDocumentText(page, blogId, diagrams)).isLocked)
    .toBe(true);
  await page.goto(diagrams.listAddress);
  await page.getByRole("button", { name: "Actions for Blog" }).press("Enter");
  const rename = page.getByRole("menuitem", { name: /^Rename/ });
  await expect(rename).toHaveAttribute("aria-disabled", "true");
  await expect(rename).toContainText(diagramIsLocked);
  await expect(rename).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** What of the top bar begins before its neighbor on the left has ended. */
export function overlapsInTopBar(page: Page): Promise<string[]> {
  return topBar(page).evaluate((bar) => {
    const parts = [
      ...bar.querySelectorAll(
        "a, button, h1, [data-testid=saved-state], [data-testid=saved-state-mark], [data-testid=linked-file], [data-public-badge], [data-level-badge], span[data-diagram-lock]",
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
