// The dashboard's places on the server build (DM-06.1, DM-06.3, NV-08.1): Personal, the person's teams
// and Shared with me, in the address and remembered in the browser, and the question where a new
// diagram goes. Each test starts its own fresh server (server-fixture.ts); the page is signed in as
// the server's admin, who makes the teams.
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { Locator, Page } from "@playwright/test";

import { reopenLastDiagramStorageState } from "../e2e/first-visit-answered";
import { openSwitchDiagram, switchChoices } from "../e2e/switch-diagram-pages";
import { admin, member, openSignUpThroughApi, setUpThroughApi, signInPage } from "./account-steps";
import { cardGrid, cardOf, expectCardNames, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";
import { createTeam, joinTeam, readPeople, signUpInPage } from "./team-steps";

const switcher = (page: Page): Locator => page.locator("[data-place-switcher]");
const placeChoices = (page: Page): Locator => page.getByRole("menuitemradio");
const editorTitle = (page: Page): Locator => page.getByTestId("editor-title");

async function choosePlace(page: Page, name: string): Promise<void> {
  await switcher(page).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
  await expect(placeChoices(page)).toHaveCount(0);
}

async function expectPlace(page: Page, name: string, diagramNames: string[]): Promise<void> {
  await expect(switcher(page)).toHaveText(new RegExp(`^\\s*Place:\\s*${name}\\s*$`));
  await expectCardNames(page, diagramNames);
}

type TwoTeams = { shopId: string; blogId: string; ordersId: string };

/** The admin with a diagram of their own, one in the team Shop and one in the team Blog. */
async function setUpTwoTeams(page: Page): Promise<TwoTeams> {
  await setUpThroughApi(page.request);
  const shopId = await createTeam(page.request, "Shop");
  const blogId = await createTeam(page.request, "Blog");
  await storeDiagram(page.request, { name: "Notes" });
  const ordersId = await storeDiagram(page.request, { name: "Orders", tableCount: 1 }, shopId);
  await storeDiagram(page.request, { name: "Posts" }, blogId);
  return { shopId, blogId, ordersId };
}

/** The names of a place's diagrams as the server lists them, by name. */
async function storedNames(page: Page, query = ""): Promise<string[]> {
  const answer = await page.request.get(`/api/diagrams${query}`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { name: string }[]).map(({ name }) => name).sort();
}

test("DM-06.1 the switcher lists Personal and both teams, and the address keeps the place", async ({
  page,
  server,
}) => {
  const { shopId, blogId } = await setUpTwoTeams(page);
  await page.goto("/");
  await expectPlace(page, "Personal", ["Notes"]);
  await expect(page).toHaveURL(`${server.origin}/`);

  await switcher(page).click();
  await expect(placeChoices(page)).toHaveText(["Personal", "Blog", "Shop"]);
  await expect(page.getByRole("menuitem", { name: "New team" })).toBeVisible();
  await page.keyboard.press("Escape");

  await choosePlace(page, "Shop");
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expectPlace(page, "Shop", ["Orders"]);
  await page.reload();
  await expectPlace(page, "Shop", ["Orders"]);

  await choosePlace(page, "Blog");
  await expectPlace(page, "Blog", ["Posts"]);
  await choosePlace(page, "Personal");
  await expect(page).toHaveURL(`${server.origin}/`);
  await expectPlace(page, "Personal", ["Notes"]);

  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/?team=${blogId}`);
  await expectPlace(page, "Blog", ["Posts"]);
  await page.goBack();
  await expectPlace(page, "Shop", ["Orders"]);
  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(`${server.origin}/`);
  await expectPlace(page, "Personal", ["Notes"]);
});

test("DM-06.1 / opens the place used last, whose address then says so, and Favorites stays in it", async ({
  page,
  server,
}) => {
  const { shopId } = await setUpTwoTeams(page);
  await page.goto(`/?team=${shopId}`);
  await expectPlace(page, "Shop", ["Orders"]);
  await page.goto("/");
  await expectPlace(page, "Shop", ["Orders"]);
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);

  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}&view=favorites`);
  await expect(page.locator("[data-dashboard-no-favorites]")).toBeVisible();
  await page.goBack();
  await expectPlace(page, "Shop", ["Orders"]);
});

test.describe("with Reopen last diagram on, as it is by default", () => {
  test.use({
    storageState: async ({ server }, use) => {
      await use(reopenLastDiagramStorageState(server.origin));
    },
  });

  test("DM-06.1 a diagram opened from a team's list leads back to that list, also after a reload", async ({
    page,
    server,
  }) => {
    const { shopId, ordersId } = await setUpTwoTeams(page);
    await page.goto("/");
    await choosePlace(page, "Shop");
    await cardOf(page, ordersId).getByRole("link").click();
    await expect(editorTitle(page)).toHaveText("Orders");

    await page.goBack();
    await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
    await expectPlace(page, "Shop", ["Orders"]);
    // The address names a place, so the reload does not reopen the diagram open last (PG-08.9).
    await page.reload();
    await expectPlace(page, "Shop", ["Orders"]);

    await cardOf(page, ordersId).getByRole("link").click();
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
    await expectPlace(page, "Shop", ["Orders"]);
  });

  test("DM-06.1 the diagram open last reopens from another place than the one shown last", async ({
    page,
    server,
  }) => {
    const { ordersId } = await setUpTwoTeams(page);
    await page.goto("/");
    await expectPlace(page, "Personal", ["Notes"]);
    await page.goto(`/d/${ordersId}`);
    await expect(editorTitle(page)).toHaveText("Orders");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("dbtablesketch.last-diagram")))
      .toBe(ordersId);
    await page.goto("/");
    await expect(page).toHaveURL(`${server.origin}/d/${ordersId}`);
    await expect(editorTitle(page)).toHaveText("Orders");
  });
});

test("DM-06.1 a team one was removed from, and one that never was, both show Personal", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const shopId = await createTeam(request, "Shop");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, shopId, { email: member.email, role: "admin" });
  await storeDiagram(page.request, { name: "Notes" });
  await storeDiagram(page.request, { name: "Orders" }, shopId);
  await page.goto(`/?team=${shopId}`);
  await expectPlace(page, "Shop", ["Orders"]);

  const memberId = (await readPeople(request, shopId)).find(
    ({ email }) => email === member.email,
  )?.user_id;
  const removed = await request.delete(`/api/teams/${shopId}/members/${memberId}`);
  expect(removed.status()).toBe(204);

  for (const address of ["/", `/?team=${shopId}`, "/?team=no-such-team", "/?shared=true"]) {
    await page.goto(address);
    await expectPlace(page, "Personal", ["Notes"]);
    await expect(page).toHaveURL(`${server.origin}/`);
  }
  await switcher(page).click();
  await expect(placeChoices(page)).toHaveText(["Personal"]);
});

test("DM-06.1 Shared with me is a place once somebody shared a diagram", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpInPage(page, member);
  await storeDiagram(page.request, { name: "Notes" });
  const contactsId = await storeDiagram(request, { name: "Contacts" });
  await page.goto("/");
  await switcher(page).click();
  await expect(placeChoices(page)).toHaveText(["Personal"]);

  // Only the place is tested here, so the grant is written straight into the database; guests.spec.ts
  // goes the whole way through an invitation.
  const database = new DatabaseSync(join(server.dataFolder, "dbtablesketch.sqlite3"));
  database.exec("PRAGMA busy_timeout = 5000");
  database
    .prepare(
      "INSERT INTO diagram_user_grants (diagram_id, user_id, level) SELECT ?, id, 'view' FROM users WHERE email = ?",
    )
    .run(contactsId, member.email);
  database.close();

  await page.reload();
  await switcher(page).click();
  await expect(placeChoices(page)).toHaveText(["Personal", "Shared with me"]);
  await page.getByRole("menuitemradio", { name: "Shared with me" }).click();
  await expect(page).toHaveURL(`${server.origin}/?shared=true`);
  await expectPlace(page, "Shared with me", ["Contacts"]);
  await page.reload();
  await expectPlace(page, "Shared with me", ["Contacts"]);
});

test("DM-06.1 DM-06.3 without a team nothing is asked, and New team opens the team made", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  await storeDiagram(page.request, { name: "Notes" });
  await page.goto("/");
  await expectPlace(page, "Personal", ["Notes"]);
  await page.getByRole("button", { name: "New diagram" }).click();
  const newDiagram = page.getByRole("dialog", { name: "New diagram" });
  await expect(newDiagram.getByRole("button", { name: "Create" })).toBeEnabled();
  await expect(newDiagram.getByLabel("Save in")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(newDiagram).toHaveCount(0);

  await switcher(page).click();
  await page.getByRole("menuitem", { name: "New team" }).click();
  const newTeam = page.getByRole("dialog", { name: "New team" });
  await newTeam.getByLabel("Team name").fill("Shop");
  await newTeam.getByRole("button", { name: "Create team" }).click();
  await expect(newTeam).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`^${server.origin}/\\?team=[^&]+$`));
  await expect(switcher(page)).toHaveText(/Shop/);
  await expect(page.getByText("No diagrams yet")).toBeVisible();
});

test("DM-06.3 New diagram has the place shown chosen, and another one can be taken", async ({
  page,
  server,
}) => {
  const { shopId, blogId } = await setUpTwoTeams(page);
  await page.goto(`/?team=${shopId}`);
  await expectPlace(page, "Shop", ["Orders"]);
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  const saveIn = dialog.getByLabel("Save in");

  await page.getByRole("button", { name: "New diagram" }).click();
  await expect(saveIn.locator("option")).toHaveText(["Personal", "Blog", "Shop"]);
  await expect(saveIn.locator("option:checked")).toHaveText("Shop");
  await dialog.getByRole("textbox").fill("Stock");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(editorTitle(page)).toHaveText("Stock");
  expect(await storedNames(page, `?team_id=${shopId}`)).toEqual(["Orders", "Stock"]);
  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/?team=${shopId}`);
  await expect(cardGrid(page).locator("[data-dashboard-diagram]")).toHaveCount(2);

  await page.getByRole("button", { name: "New diagram" }).click();
  await dialog.getByRole("textbox").fill("Authors");
  await saveIn.selectOption("Blog");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(editorTitle(page)).toHaveText("Authors");
  expect(await storedNames(page, `?team_id=${blogId}`)).toEqual(["Authors", "Posts"]);
  expect(await storedNames(page, `?team_id=${shopId}`)).toEqual(["Orders", "Stock"]);
  expect(await storedNames(page)).toEqual(["Notes"]);
});

test("DM-06.3 Make a copy on a card asks where, and shows the copy only in its own place", async ({
  page,
}) => {
  const { shopId, ordersId } = await setUpTwoTeams(page);
  await page.goto(`/?team=${shopId}`);
  const dialog = page.getByRole("dialog", { name: "Make a copy" });
  const openDialog = async () => {
    await cardOf(page, ordersId).hover();
    await cardOf(page, ordersId).getByRole("button", { name: "Diagram actions" }).click();
    await page.getByRole("menuitem", { name: "Make a copy" }).click();
    await expect(dialog).toBeVisible();
  };

  await openDialog();
  await expect(dialog.getByLabel("Save in").locator("option:checked")).toHaveText("Shop");
  await dialog.getByLabel("Save in").selectOption("Personal");
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(page.getByText("Copy made and saved in Personal", { exact: true })).toBeVisible();
  await expectPlace(page, "Shop", ["Orders"]);
  expect(await storedNames(page)).toEqual(["Copy of Orders", "Notes"]);

  await openDialog();
  // Chosen anew each time.
  await expect(dialog.getByLabel("Save in").locator("option:checked")).toHaveText("Shop");
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(cardGrid(page).locator("[data-dashboard-diagram]")).toHaveCount(2);
  expect(await storedNames(page, `?team_id=${shopId}`)).toEqual(["Copy of Orders", "Orders"]);
});

test("DM-06.3 NV-08.1 in the editor a copy goes into the chosen team, and Switch diagram lists the diagram's place", async ({
  page,
}) => {
  const { shopId, blogId, ordersId } = await setUpTwoTeams(page);
  await storeDiagram(page.request, { name: "Stock" }, shopId);
  // Opened by its address: the browser remembers no place yet.
  await page.goto(`/d/${ordersId}`);
  await expect(editorTitle(page)).toHaveText("Orders");
  await openSwitchDiagram(page);
  await expect(switchChoices(page)).toHaveText([/^\s*Stock/]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Make a copy/ }).click();
  const dialog = page.getByRole("dialog", { name: "Make a copy" });
  await expect(dialog.getByLabel("Save in").locator("option:checked")).toHaveText("Personal");
  await dialog.getByLabel("Save in").selectOption("Blog");
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(editorTitle(page)).toHaveText("Copy of Orders");
  expect(await storedNames(page, `?team_id=${blogId}`)).toEqual(["Copy of Orders", "Posts"]);
  expect(await storedNames(page)).toEqual(["Notes"]);
});

test("DM-06.3 a team one was removed from meanwhile takes no diagram, and the dialog says why", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const shopId = await createTeam(request, "Shop");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, shopId, { email: member.email, role: "member" });
  await page.goto(`/?team=${shopId}`);
  await expect(switcher(page)).toHaveText(/Shop/);
  const left = await page.request.delete(`/api/teams/${shopId}/members/me`);
  expect(left.status()).toBe(204);

  await page.getByRole("button", { name: "New diagram" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByTestId("launchpad-problem")).toContainText(
    "You are not in this team any more, so nothing was saved in it.",
  );
  expect(await storedNames(page)).toEqual([]);
  const inTeam = await request.get(`/api/diagrams?team_id=${shopId}`);
  expect(await inTeam.json()).toEqual([]);
});

test("DM-06.3 Save to account asks a person in a team where, and Cancel moves nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const shopId = await createTeam(request, "Shop");
  await signInPage(page, admin);
  await page.goto(`/?team=${shopId}`);
  await expect(switcher(page)).toHaveText(/Shop/);
  await page.goto("/draw?new");
  await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/draw\/d\/[^/]+$/);

  const saveButton = page
    .getByRole("banner")
    .getByRole("button", { name: "Save to account", exact: true });
  const question = page.getByRole("dialog", { name: "Where should it go?" });
  await saveButton.click();
  await expect(question.getByLabel("Save in").locator("option:checked")).toHaveText("Shop");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(page).toHaveURL(/\/draw\/d\/[^/]+$/);
  expect(await storedNames(page, `?team_id=${shopId}`)).toEqual([]);

  await saveButton.click();
  await question.getByRole("button", { name: "Save to account" }).click();
  await expect(page.getByText("Saved to your account", { exact: true })).toBeVisible();
  expect(await storedNames(page, `?team_id=${shopId}`)).toHaveLength(1);
  expect(await storedNames(page)).toEqual([]);
});
