// Steps of the page of a team's groups (TM-05.6), shared by the design preview and the server build.
import { expect, type Locator, type Page } from "@playwright/test";

export const groupRow = (page: Page, name: string) => page.locator(`[data-group="${name}"]`);
export const groupMembers = (page: Page, name: string) =>
  groupRow(page, name)
    .getByRole("list", { name: `Members of ${name}` })
    .getByRole("listitem");
export const groupsNotice = (page: Page) => page.getByTestId("groups-notice");
export const newGroupButton = (page: Page) => page.getByRole("button", { name: "New group" });
export const deleteGroupButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Delete ${name}` });
export const levelButton = (page: Page, name: string, levelName: string) =>
  page.getByRole("button", { name: `Default level of ${name}: ${levelName}`, exact: true });

/** Moves down an open menu with the arrow key until the item has the focus, then takes it. */
async function takeMenuItemByKeyboard(page: Page, menuItem: Locator): Promise<void> {
  await expect(menuItem).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(menuItem).toBeFocused({ timeout: 250 });
  }).toPass();
  await page.keyboard.press("Enter");
}

/** Makes the group with the keyboard alone, with Can comment as its default level. */
export async function makeGroupByKeyboard(page: Page, name: string): Promise<void> {
  await newGroupButton(page).press("Enter");
  const dialog = page.getByRole("dialog", { name: "New group" });
  await expect(dialog.getByLabel("Group name")).toBeFocused();
  await page.keyboard.type(name);
  await dialog.getByRole("button", { name: "Default level: None" }).press("Enter");
  await takeMenuItemByKeyboard(page, page.getByRole("menuitemradio", { name: "Can comment" }));
  await expect(dialog.getByRole("button", { name: "Default level: Can comment" })).toBeFocused();
  await dialog.getByRole("button", { name: "Create group" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(groupsNotice(page)).toHaveText(`The group ${name} was made.`);
  await expect(newGroupButton(page)).toBeFocused();
  await expect(groupRow(page, name)).toContainText("Nobody is in this group yet.");
  await expect(levelButton(page, name, "Can comment")).toBeVisible();
}

/** Checks or unchecks the people with the space bar and saves. */
export async function toggleMembersByKeyboard(
  page: Page,
  groupName: string,
  personNames: string[],
): Promise<void> {
  const membersButton = page.getByRole("button", { name: `Change the members of ${groupName}` });
  await membersButton.press("Enter");
  const dialog = page.getByRole("dialog", { name: `Members of ${groupName}` });
  for (const personName of personNames) {
    await dialog.getByRole("checkbox", { name: personName }).press("Space");
  }
  await dialog.getByRole("button", { name: "Save" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(groupsNotice(page)).toHaveText(`The members of ${groupName} are saved.`);
  await expect(membersButton).toBeFocused();
}

export async function chooseDefaultLevel(
  page: Page,
  name: string,
  levelName: string,
  newLevelName: string,
): Promise<void> {
  await levelButton(page, name, levelName).press("Enter");
  await takeMenuItemByKeyboard(
    page,
    page.getByRole("menuitemradio", { name: newLevelName, exact: true }),
  );
  await expect(groupsNotice(page)).toHaveText(
    `Default level of ${name}: ${newLevelName}, for diagrams made or moved here from now on.`,
  );
  await expect(levelButton(page, name, newLevelName)).toBeFocused();
}

export async function expectNoSidewaysScrolling(page: Page): Promise<void> {
  const sidewaysPixels = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sidewaysPixels).toBeLessThanOrEqual(0);
}
