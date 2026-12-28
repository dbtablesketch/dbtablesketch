// Moving a diagram on the server build: into a folder from a card's menu (DM-02.3), and to another
// place from there and from Diagram settings (DM-06.4, DM-06.5), with its discussions (DS-06.7). Each
// test starts its own fresh server (server-fixture.ts).
import type { Locator, Page } from "@playwright/test";

import { openDiagramSettings } from "../e2e/diagram-settings-steps";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { openSwitchDiagram, switchChoices } from "../e2e/switch-diagram-pages";
import { shareShopWithMember, readTeamId } from "./access-steps";
import { member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import {
  cardOf,
  expectCardNames,
  goBackThroughTheLogo,
  openCardMenu,
  putInFolder,
  storeDiagram,
  storeFolder,
} from "./dashboard-pages";
import {
  onlineShopId,
  onlineShopText,
  openOnlineShop,
  pageInAnotherBrowser,
} from "./diagram-steps";
import {
  answerThroughApi,
  discussionRow,
  discussionsAddress,
  messageShown,
  openDiscussion,
  openDiscussionsTab,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import {
  cleo,
  createTeam,
  joinTeam,
  makeTeamOfThree,
  readPeople,
  signUpInPage,
} from "./team-steps";

const moveToFolder = (page: Page) => page.getByRole("menuitem", { name: "Move to folder" });
const moveTo = (page: Page) => page.getByRole("menuitem", { name: "Move to", exact: true });
const folderChoices = (page: Page) => page.getByRole("menuitemradio");
const linkOf = (page: Page, diagramId: string) =>
  cardOf(page, diagramId).locator("[data-diagram-link]");
const moveDialog = (page: Page, diagramName: string) =>
  page.getByRole("dialog", { name: `Move "${diagramName}"` });
const outlook = (dialog: Locator) => dialog.locator("[data-move-outlook]");
const moveButton = (dialog: Locator) => dialog.getByRole("button", { name: "Move", exact: true });

/** Axe on the dialog once Move can be used: its color fades in, and half of it has too little contrast. */
async function expectAccessibleDialog(page: Page, dialog: Locator, where: string): Promise<void> {
  await expect(moveButton(dialog)).toBeEnabled();
  await expect(moveButton(dialog)).toHaveCSS("opacity", "1");
  await expectNoAxeViolationsInBothThemes(page, where);
}

async function openMoveToFolder(page: Page, diagramId: string): Promise<void> {
  await openCardMenu(page, diagramId);
  await moveToFolder(page).click();
  await expect(folderChoices(page).first()).toBeVisible();
}

async function openMoveDialog(page: Page, diagram: { id: string; name: string }): Promise<Locator> {
  await openCardMenu(page, diagram.id);
  await moveTo(page).click();
  const dialog = moveDialog(page, diagram.name);
  await expect(dialog).toBeVisible();
  return dialog;
}

test("DM-02.3 Move to folder lists the place's folders and No folder, and is no edit", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  const listed = async () =>
    ((await (await page.request.get("/api/diagrams")).json()) as Record<string, unknown>[])[0];
  const before = await listed();

  await page.goto("/");
  await openCardMenu(page, ordersId);
  await expect(moveToFolder(page)).toHaveCount(0);
  // Without a team there is no other place either.
  await expect(moveTo(page)).toHaveCount(0);
  await page.keyboard.press("Escape");

  const billingId = await storeFolder(page.request, "Billing");
  await storeFolder(page.request, "Archive");
  await page.reload();
  await openMoveToFolder(page, ordersId);
  await expect(folderChoices(page)).toHaveText(["Archive", "Billing", "No folder"]);
  await expect(folderChoices(page).last()).toHaveAttribute("aria-checked", "true");
  await expectNoAxeViolationsInBothThemes(page, "Move to folder", true);
  await folderChoices(page).filter({ hasText: "Billing" }).click();
  await expect(page.getByText('Moved "Orders" to the folder Billing')).toBeVisible();
  await expect(page.locator("[data-folder-count]")).toHaveText(["No diagrams", "1 diagram"]);
  // Nothing but the folder has changed: no revision and no time of an edit.
  expect(await listed()).toEqual({ ...before, folder_id: billingId });

  await openMoveToFolder(page, ordersId);
  await expect(folderChoices(page).filter({ hasText: "Billing" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("DM-02.3 a diagram taken out of the open folder leaves it, and the focus goes on", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const billingId = await storeFolder(page.request, "Billing");
  const invoicesId = await storeDiagram(page.request, { name: "Invoices" });
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await putInFolder(page.request, invoicesId, billingId);
  await putInFolder(page.request, ordersId, billingId);

  await page.goto(`/?folder=${billingId}`);
  await expectCardNames(page, ["Orders", "Invoices"]);
  await openMoveToFolder(page, ordersId);
  await folderChoices(page).filter({ hasText: "No folder" }).click();
  await expectCardNames(page, ["Invoices"]);
  await expect(page.getByText('"Orders" is in no folder now')).toBeVisible();
  await expect(linkOf(page, invoicesId)).toBeFocused();
  await openMoveToFolder(page, invoicesId);
  await folderChoices(page).filter({ hasText: "No folder" }).click();
  await expect(cardOf(page, invoicesId)).toHaveCount(0);
  await expect(page.locator("[data-place-switcher]")).toBeFocused();
});

test("DM-02.3 a folder that somebody deleted meanwhile takes nothing, and is listed no more", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const billingId = await storeFolder(page.request, "Billing");
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  await openMoveToFolder(page, ordersId);
  expect((await page.request.delete(`/api/folders/${billingId}`)).status()).toBe(204);
  await folderChoices(page).filter({ hasText: "Billing" }).click();
  await expect(page.getByText('"Orders" was not moved')).toBeVisible();
  await expect(page.locator("[data-folder-name]")).toHaveCount(0);
  await expectCardNames(page, ["Orders"]);
});

for (const { level, isOffered } of [
  { level: "view", isOffered: false },
  { level: "edit", isOffered: true },
  { level: "admin", isOffered: true },
] as const) {
  test(`DM-02.3 DM-06.4 with ${level} a team's member is offered ${isOffered ? "its folders alone" : "neither"}`, async ({
    page,
    request,
  }) => {
    await shareShopWithMember(page, request, level);
    const teamId = await readTeamId(page.request);
    await storeFolder(request, "Billing", teamId);
    await page.goto(`/?team=${teamId}`);
    await expect(page.locator("[data-folder-name]")).toHaveText(["Billing"]);
    await openCardMenu(page, onlineShopId);
    await expect(moveToFolder(page)).toHaveCount(isOffered ? 1 : 0);
    // An admin level on the diagram is a grant here, and taking it out needs a role in the team.
    await expect(moveTo(page)).toHaveCount(0);
  });
}

test("DM-06.4 DM-06.5 Move to says who loses access before the diagram leaves the team", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const ordersId = await storeDiagram(request, { name: "Orders" }, teamId);
  const stockId = await storeDiagram(request, { name: "Stock" }, teamId);
  const published = await request.put(`/api/diagrams/${ordersId}/visibility`, {
    data: { visibility: "public" },
  });
  const { share_id: shareId } = (await published.json()) as { share_id: string };
  // The page is the team's admin, who has no diagram of their own.
  await page.goto(`/?team=${teamId}`);
  await expect(cardOf(page, stockId)).toBeVisible();

  const dialog = await openMoveDialog(page, { id: ordersId, name: "Orders" });
  await expect(dialog.getByLabel("Move to").getByRole("option")).toHaveText(["Personal"]);
  await expect(outlook(dialog)).toContainText("2 people lose access.");
  await expect(outlook(dialog)).toContainText(
    "The diagram is public: anyone with its link can still open it.",
  );
  await expectAccessibleDialog(page, dialog, "the dialog of a move");
  await page.setViewportSize({ width: 360, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    cardOf(page, ordersId).getByRole("button", { name: "Diagram actions" }),
  ).toBeFocused();
  expect((await request.get(`/api/diagrams/${ordersId}`)).status()).toBe(200);

  await openMoveDialog(page, { id: ordersId, name: "Orders" });
  await moveButton(dialog).click();
  await expect(dialog).toHaveCount(0);
  await expectCardNames(page, ["Stock"]);
  await expect(linkOf(page, stockId)).toBeFocused();
  expect((await request.get(`/api/diagrams/${ordersId}`)).status()).toBe(404);
  expect((await request.get(`/api/shared/${shareId}`)).status()).toBe(200);

  await expect(page.getByText('Moved "Orders" to Personal')).toBeVisible();
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expectCardNames(page, ["Orders"]);
  await expect(page).toHaveURL(`${server.origin}/`);
});

test("DM-06.4 a personal diagram goes to the team chosen, and nobody loses access", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await createTeam(page.request, "Lab");
  const shopId = await createTeam(page.request, "Shop");
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  const dialog = await openMoveDialog(page, { id: ordersId, name: "Orders" });
  await expect(dialog.getByLabel("Move to").getByRole("option")).toHaveText(["Lab", "Shop"]);
  await dialog.getByLabel("Move to").selectOption("Shop");
  await expect(outlook(dialog)).toContainText("Nobody loses access.");
  await expect(outlook(dialog)).toContainText("The people of Shop get the access");
  await expect(outlook(dialog)).not.toContainText("public");
  await expect(outlook(dialog)).not.toContainText("discussion");
  await moveButton(dialog).click();
  await expect(cardOf(page, ordersId)).toHaveCount(0);
  await expect(page.locator("[data-place-switcher]")).toBeFocused();
  await page.goto(`/?team=${shopId}`);
  await expectCardNames(page, ["Orders"]);
});

test("DS-06.7 Move to says that the discussions go along, and who lost the diagram finds none", async ({
  page,
  request,
  browser,
  server,
}) => {
  // The page is the member's, who may comment; the team's owner moves the shop.
  await shareShopWithMember(page, request, "comment");
  const teamId = await readTeamId(request);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await answerThroughApi(request, threadId, "One is a copy.");
  for (const text of ["Is this table used?", "Who owns this?"]) {
    await startDiscussionThroughApi(request, text);
  }
  await resolveThroughApi(request, await startDiscussionThroughApi(request, "Is this done?"));

  const ownerPage = await pageInAnotherBrowser(browser, server.origin);
  await ownerPage.goto(`/?team=${teamId}`);
  const dialog = await openMoveDialog(ownerPage, { id: onlineShopId, name: "Online shop" });
  await expect(outlook(dialog)).toContainText("1 person loses access.");
  await expect(outlook(dialog)).toContainText(
    "Its 4 discussions go with it, and the people there can read them.",
  );
  await moveButton(dialog).click();
  await expect(dialog).toHaveCount(0);

  for (const address of [discussionsAddress, `${discussionsAddress}/${threadId}`]) {
    expect((await page.request.get(address)).status(), address).toBe(404);
  }
  await openOnlineShop(ownerPage);
  await openDiscussionsTab(ownerPage);
  await openDiscussion(ownerPage, "Why two totals?");
  await expect(messageShown(ownerPage, "One is a copy.")).toBeVisible();
});

test("DS-06.7 the people of the team a diagram comes into read its discussion in the panel", async ({
  page,
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Shop");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const created = await request.post("/api/diagrams", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await startDiscussionThroughApi(request, "Why two totals?");
  expect((await page.request.get(discussionsAddress)).status()).toBe(404);

  const ownerPage = await pageInAnotherBrowser(browser, server.origin);
  await ownerPage.goto("/");
  const dialog = await openMoveDialog(ownerPage, { id: onlineShopId, name: "Online shop" });
  await expect(outlook(dialog)).toContainText(
    "Its discussion goes with it, and the people there can read it.",
  );
  await moveButton(dialog).click();
  await expect(dialog).toHaveCount(0);

  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Why two totals?")).toBeVisible();
});

test("DM-06.4 a refusal is said in the dialog, and nothing has moved", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const ordersId = await storeDiagram(request, { name: "Orders" }, teamId);
  await page.goto(`/?team=${teamId}`);
  const dialog = await openMoveDialog(page, { id: ordersId, name: "Orders" });
  await expect(moveButton(dialog)).toBeEnabled();
  const cleoId = (await readPeople(request, teamId)).find(
    ({ email }) => email === cleo.email,
  )?.user_id;
  const lowered = await request.patch(`/api/teams/${teamId}/members/${cleoId}`, {
    data: { role: "member" },
  });
  expect(lowered.ok()).toBe(true);
  await moveButton(dialog).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expectCardNames(page, ["Orders"]);
  expect((await request.get(`/api/diagrams/${ordersId}`)).status()).toBe(200);
});

test("DM-06.4 a team that is gone meanwhile takes no diagram", async ({ page }) => {
  await setUpThroughApi(page.request);
  const labId = await createTeam(page.request, "Lab");
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  const dialog = await openMoveDialog(page, { id: ordersId, name: "Orders" });
  await expect(moveButton(dialog)).toBeEnabled();
  const deleted = await page.request.delete(`/api/teams/${labId}`, {
    data: { confirmation: "Lab" },
  });
  expect(deleted.status()).toBe(204);
  await moveButton(dialog).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expectCardNames(page, ["Orders"]);
});

test("DM-06.4 Move to in Diagram settings keeps the diagram open, and the way back leads to its new place", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const shopId = await createTeam(page.request, "Shop");
  await storeDiagram(page.request, { name: "Stock" }, shopId);
  const notesId = await storeDiagram(page.request, { name: "Notes" });
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  await expect(cardOf(page, notesId)).toBeVisible();
  await linkOf(page, ordersId).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  const settings = await openDiagramSettings(page);
  await expect(settings.locator("[data-place-name]")).toHaveText("Personal");
  await settings.getByRole("button", { name: "Move to" }).click();
  const dialog = moveDialog(page, "Orders");
  await expect(outlook(dialog)).toContainText("Nobody loses access.");
  await expectAccessibleDialog(page, dialog, "the dialog of a move over Diagram settings");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Move to" })).toBeFocused();

  await settings.getByRole("button", { name: "Move to" }).click();
  await moveButton(dialog).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Moved "Orders" to Shop')).toBeVisible();
  await expect(settings.locator("[data-place-name]")).toHaveText("Shop");
  await settings.getByRole("button", { name: "Cancel" }).click();
  await expect(settings).toHaveCount(0);
  await expect(page).toHaveURL(`${server.origin}/d/${ordersId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  await openSwitchDiagram(page);
  await expect(switchChoices(page)).toHaveText([/^\s*Stock/]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await goBackThroughTheLogo(page);
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expect(cardOf(page, ordersId)).toBeVisible();
  await expect(cardOf(page, notesId)).toHaveCount(0);
});

test("DM-06.4 Diagram settings has no Move to without another place, or for a plain member", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "admin");
  const accessRead = page.waitForResponse((response) =>
    response.url().endsWith(`/api/diagrams/${onlineShopId}/access`),
  );
  await page.goto(`/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  const settings = await openDiagramSettings(page);
  expect((await accessRead).status()).toBe(200);
  await expect(settings.getByRole("radiogroup", { name: "View access" })).toBeVisible();
  await expect(settings.locator("[data-diagram-place]")).toHaveCount(0);
});
