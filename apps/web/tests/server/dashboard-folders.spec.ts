// The dashboard's folders on the server build (DM-02.1, DM-02.4, DM-02.5, DM-02.6). Each test starts
// its own fresh server (server-fixture.ts); the page is signed in as the server's admin unless the
// test says otherwise.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { cardOf, expectCardNames, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";
import { createTeam, joinTeam, signUpInPage } from "./team-steps";

const folderLink = (page: Page, name: string) =>
  page.getByRole("list", { name: "Folders" }).getByRole("link", { name: new RegExp(`^${name}`) });
const folderNames = (page: Page) => page.locator("[data-folder-name]");
const folderCounts = (page: Page) => page.locator("[data-folder-count]");
const openFolderName = (page: Page, name: string) =>
  page.locator("[data-open-folder]").getByRole("heading", { name, exact: true });

async function chooseFolderAction(page: Page, folderName: string, action: string): Promise<void> {
  await page.getByRole("button", { name: `Actions for the folder ${folderName}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

/** Makes a folder through the API, in a team or of the person's own, and returns its id. */
async function storeFolder(
  request: APIRequestContext,
  name: string,
  teamId?: string,
): Promise<string> {
  const path = teamId === undefined ? "/api/folders" : `/api/teams/${teamId}/folders`;
  const made = await request.post(path, { data: { name } });
  expect(made.status()).toBe(201);
  return ((await made.json()) as { id: string }).id;
}

async function putInFolder(
  request: APIRequestContext,
  diagramId: string,
  folderId: string,
): Promise<void> {
  const put = await request.put(`/api/diagrams/${diagramId}/folder`, {
    data: { folder_id: folderId },
  });
  expect(put.status()).toBe(204);
}

/** The team Shop with the folder Billing, two diagrams in it and one in none. */
async function setUpShop(page: Page) {
  await setUpThroughApi(page.request);
  const shopId = await createTeam(page.request, "Shop");
  const billingId = await storeFolder(page.request, "Billing", shopId);
  const invoicesId = await storeDiagram(page.request, { name: "Invoices" }, shopId);
  const paymentsId = await storeDiagram(page.request, { name: "Payments" }, shopId);
  await storeDiagram(page.request, { name: "Orders" }, shopId);
  await putInFolder(page.request, invoicesId, billingId);
  await putInFolder(page.request, paymentsId, billingId);
  return { shopId, billingId, invoicesId, paymentsId };
}

test("DM-02.1 New folder makes a folder in the place shown, and a taken name is refused there only", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const shopId = await createTeam(page.request, "Shop");
  await storeDiagram(page.request, { name: "Notes" });
  await storeDiagram(page.request, { name: "Orders" }, shopId);
  const dialog = page.getByRole("dialog", { name: "New folder" });
  const nameField = dialog.getByLabel("Folder name");

  await page.goto("/?view=all");
  await page.getByRole("button", { name: "New folder" }).click();
  await nameField.fill("   ");
  await page.keyboard.press("Enter");
  await expect(dialog.locator('[data-field-error="folder-name"]')).toBeVisible();
  await expect(nameField).toBeFocused();
  await nameField.fill(" Drafts ");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(folderNames(page)).toHaveText(["Drafts"]);
  await expect(folderCounts(page)).toHaveText(["No diagrams"]);
  await expect(folderLink(page, "Drafts")).toBeFocused();

  await page.getByRole("button", { name: "New folder" }).click();
  await nameField.fill("DRAFTS");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("There is a folder with this name already.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.goto(`/?team=${shopId}`);
  await expectCardNames(page, ["Orders"]);
  await expect(folderNames(page)).toHaveCount(0);
  await page.getByRole("button", { name: "New folder" }).click();
  await nameField.fill("Drafts");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(folderNames(page)).toHaveText(["Drafts"]);
  await page.reload();
  await expect(folderNames(page)).toHaveText(["Drafts"]);

  await chooseFolderAction(page, "Drafts", "Rename");
  const rename = page.getByRole("dialog", { name: 'Rename "Drafts"' });
  await rename.getByLabel("Folder name").fill("Archive");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(rename).toHaveCount(0);
  await expect(folderNames(page)).toHaveText(["Archive"]);
});

test("DM-02.1 a place without a diagram offers New folder too", async ({ page }) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(page.getByText("No diagrams yet")).toBeVisible();
  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await dialog.getByLabel("Folder name").fill("Drafts");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(folderNames(page)).toHaveText(["Drafts"]);
  await expect(page.getByText("No diagrams yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New folder" })).toHaveCount(1);
});

test("DM-02.4 a folder opens at its own address, which a reload, Back and the sort keep", async ({
  page,
  server,
}) => {
  const { shopId, billingId, invoicesId } = await setUpShop(page);
  await page.goto(`/?team=${shopId}`);
  const allTeamDiagrams = page.getByRole("button", { name: "All team diagrams" });
  await expect(allTeamDiagrams).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Sort: / }).click();
  await page.getByRole("menuitemradio", { name: "Name" }).click();
  await expectCardNames(page, ["Invoices", "Orders", "Payments"]);
  await expect(folderCounts(page)).toHaveText(["2 diagrams"]);

  await folderLink(page, "Billing").click();
  const folderAddress = `${server.origin}/?team=${shopId}&folder=${billingId}`;
  await expect(page).toHaveURL(folderAddress);
  await expect(openFolderName(page, "Billing")).toBeVisible();
  await expectCardNames(page, ["Invoices", "Payments"]);
  await expect(allTeamDiagrams).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(openFolderName(page, "Billing")).toBeVisible();
  await expectCardNames(page, ["Invoices", "Payments"]);

  await cardOf(page, invoicesId).getByRole("link").click();
  await expect(page.getByTestId("editor-title")).toHaveText("Invoices");
  await page.goBack();
  await expect(page).toHaveURL(folderAddress);
  await expectCardNames(page, ["Invoices", "Payments"]);

  await page.getByRole("link", { name: "Back to all diagrams" }).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expectCardNames(page, ["Invoices", "Orders", "Payments"]);
  await page.goBack();
  await expectCardNames(page, ["Invoices", "Payments"]);
});

test("DM-02.4 Favorites from inside a folder shows those of the whole place", async ({
  page,
  server,
}) => {
  const { shopId, billingId } = await setUpShop(page);
  const starredId = await storeDiagram(page.request, { name: "Stock" }, shopId);
  expect((await page.request.put(`/api/diagrams/${starredId}/favorite`)).status()).toBe(204);
  await page.goto(`/?team=${shopId}&folder=${billingId}`);
  await expect(openFolderName(page, "Billing")).toBeVisible();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}&view=favorites`);
  await expectCardNames(page, ["Stock"]);
  await expect(page.locator("[data-open-folder]")).toHaveCount(0);
  await page.goBack();
  await expect(openFolderName(page, "Billing")).toBeVisible();
});

test("DM-02.4 a folder that is gone shows its place, whose address then says so", async ({
  page,
  server,
}) => {
  const { shopId, billingId } = await setUpShop(page);
  await storeDiagram(page.request, { name: "Notes" });
  await page.goto(`/?team=${shopId}&folder=no-such-folder`);
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expect(folderNames(page)).toHaveText(["Billing"]);
  // A team's folder is none of the person's own.
  await page.goto(`/?folder=${billingId}`);
  await expect(page).toHaveURL(`${server.origin}/`);
  await expectCardNames(page, ["Notes"]);
});

test("DM-02.4 New diagram in an open folder makes the diagram in it", async ({ page }) => {
  const { shopId, billingId } = await setUpShop(page);
  await page.goto(`/?team=${shopId}&folder=${billingId}`);
  await expect(openFolderName(page, "Billing")).toBeVisible();
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox").fill("Refunds");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Refunds");
  const listed = await page.request.get(`/api/diagrams?team_id=${shopId}`);
  const refunds = ((await listed.json()) as { name: string; folder_id: string | null }[]).find(
    ({ name }) => name === "Refunds",
  );
  expect(refunds?.folder_id).toBe(billingId);
});

test("DM-02.6 deleting an open folder asks first, keeps its diagrams and shows the place", async ({
  page,
  server,
}) => {
  const { shopId, billingId } = await setUpShop(page);
  await page.goto(`/?team=${shopId}&folder=${billingId}`);
  const question = page.getByRole("dialog", { name: 'Delete "Billing"?' });
  await chooseFolderAction(page, "Billing", "Delete");
  await expect(question).toContainText("Its 2 diagrams stay, without a folder.");
  await expect(question).not.toContainText("Diagrams you cannot open");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(openFolderName(page, "Billing")).toBeVisible();

  await chooseFolderAction(page, "Billing", "Delete");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(question).toHaveCount(0);
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expect(page.locator("[data-dashboard-diagram]")).toHaveCount(3);
  await expect(folderNames(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-dashboard-diagram]")).toHaveCount(3);
  await expect(folderNames(page)).toHaveCount(0);
});

test("DM-02.5 DM-02.6 a member counts only what they can open, and is told that the others stay", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const shopId = await createTeam(request, "Shop");
  const billingId = await storeFolder(request, "Billing", shopId);
  const secretId = await storeDiagram(request, { name: "Secret" }, shopId);
  await putInFolder(request, secretId, billingId);
  await signUpInPage(page, member);
  await joinTeam(request, page.request, shopId, { email: member.email, role: "member" });
  const groups = await request.get(`/api/teams/${shopId}/groups`);
  const everyone = ((await groups.json()) as { id: string; is_everyone: boolean }[]).find(
    ({ is_everyone }) => is_everyone,
  );
  // Whatever Everyone gets on a new diagram, the member has nothing on this one.
  await request.delete(`/api/diagrams/${secretId}/access/groups/${everyone?.id}`);
  const invoicesId = await storeDiagram(page.request, { name: "Invoices" }, shopId);
  await putInFolder(page.request, invoicesId, billingId);

  await page.goto(`/?team=${shopId}`);
  await expect(folderCounts(page)).toHaveText(["1 diagram"]);
  await expect(page.getByText("Secret")).toHaveCount(0);
  await chooseFolderAction(page, "Billing", "Delete");
  await expect(page.getByRole("dialog", { name: 'Delete "Billing"?' })).toContainText(
    "Its 1 diagram stays, without a folder. Diagrams you cannot open stay too.",
  );
});

test("DM-02.4 axe finds nothing on the folders, an open one, its menu and the dialogs", async ({
  page,
}) => {
  const { shopId } = await setUpShop(page);
  await page.goto(`/?team=${shopId}`);
  await expect(folderNames(page)).toHaveText(["Billing"]);
  await expectNoAxeViolationsInBothThemes(page, "the folders");
  await page.getByRole("button", { name: "New folder" }).click();
  await expect(page.getByRole("dialog", { name: "New folder" })).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the New folder dialog");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await folderLink(page, "Billing").click();
  await expect(openFolderName(page, "Billing")).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "an open folder");
  await page.getByRole("button", { name: "Actions for the folder Billing" }).click();
  await expectNoAxeViolationsInBothThemes(page, "the folder's menu", true);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("dialog", { name: 'Delete "Billing"?' })).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the question before a delete");
});
