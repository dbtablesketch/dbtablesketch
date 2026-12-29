// The dashboard's templates (TP-01.7) and tools (IM-12.5) on the server build: without a team one
// click makes the diagram in Personal, and a person in a team is asked where, with the place shown
// chosen first. Each test starts its own fresh server (server-fixture.ts).
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { waitForCanvas } from "../e2e/canvas-diagrams";
import { renameDiagram } from "../e2e/diagram-files";
import { reopenLastDiagramStorageState } from "../e2e/first-visit-answered";
import {
  chooseTemplate,
  expectCardsInTheColumn,
  startPageTools,
  templateCard,
  templateCards,
} from "../e2e/start-page-pages";
import { member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { cardGrid, cardOf, expectCardNames, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";
import { createTeam, joinTeam, signUpInPage } from "./team-steps";

const unreachable = "Could not reach the server. Check your connection and try again.";

const placeDialog = (page: Page) => page.getByRole("dialog", { name: "New diagram from Blog" });
const chosenPlace = (page: Page) =>
  placeDialog(page).getByLabel("Save in").locator("option:checked");
const createButton = (page: Page) => placeDialog(page).getByRole("button", { name: "Create" });

/** The names of a place's diagrams as the server lists them, by name. */
async function storedNames(page: Page, teamId?: string): Promise<string[]> {
  const answer = await page.request.get(
    teamId === undefined ? "/api/diagrams" : `/api/diagrams?team_id=${teamId}`,
  );
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { name: string }[]).map(({ name }) => name).sort();
}

const unchangedTemplateDiagrams = (page: Page) =>
  page.evaluate(() => localStorage.getItem("dbtablesketch.unchanged-template-diagrams"));

test("TP-01.1 TP-01.7 without a team one click makes the diagram in Personal, and again another", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(templateCards(page)).toHaveCount(5);

  await chooseTemplate(page, "Blog");
  await waitForCanvas(page);
  await expect(page.locator("[data-table-node]")).toHaveCount(9);
  const firstAddress = page.url();
  expect(await storedNames(page)).toEqual(["Blog"]);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expectCardNames(page, ["Blog"]);
  await chooseTemplate(page, "Blog");
  expect(page.url()).not.toBe(firstAddress);
  expect(await storedNames(page)).toEqual(["Blog", "Blog"]);
});

test("TP-01.7 a person in a team is asked where, with the place shown chosen first", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const shopId = await createTeam(page.request, "Shop");
  const writersId = await createTeam(page.request, "Writers");

  await page.goto(`/?team=${shopId}`);
  await templateCard(page, "Blog").click();
  await expect(placeDialog(page).getByLabel("Save in").locator("option")).toHaveText([
    "Personal",
    "Shop",
    "Writers",
  ]);
  await expect(chosenPlace(page)).toHaveText("Shop");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  }

  // Cancel makes nothing, and another choice is forgotten.
  await placeDialog(page).getByLabel("Save in").selectOption("Writers");
  await placeDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(placeDialog(page)).toHaveCount(0);
  expect(await storedNames(page, writersId)).toEqual([]);

  await templateCard(page, "Blog").click();
  await expect(chosenPlace(page)).toHaveText("Shop");
  await createButton(page).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  expect(await storedNames(page, shopId)).toEqual(["Blog"]);

  // Another place than the one shown can be taken.
  await page.goto(`/?team=${shopId}`);
  await expectCardNames(page, ["Blog"]);
  await templateCard(page, "Blog").click();
  await placeDialog(page).getByLabel("Save in").selectOption("Personal");
  await createButton(page).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  expect(await storedNames(page)).toEqual(["Blog"]);
  expect(await storedNames(page, shopId)).toEqual(["Blog"]);
  expect(await storedNames(page, writersId)).toEqual([]);
});

test("TP-01.7 a team one was removed from meanwhile takes nothing, and the dialog says why", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const shopId = await createTeam(request, "Shop");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, shopId, { email: member.email, role: "member" });
  await page.goto(`/?team=${shopId}`);
  await templateCard(page, "Blog").click();
  await expect(chosenPlace(page)).toHaveText("Shop");
  const left = await page.request.delete(`/api/teams/${shopId}/members/me`);
  expect(left.status()).toBe(204);

  await createButton(page).click();
  await expect(placeDialog(page).getByRole("alert")).toContainText(
    "You are not in this team any more, so nothing was saved in it.",
  );
  expect(await storedNames(page)).toEqual([]);
  const inTeam = await request.get(`/api/diagrams?team_id=${shopId}`);
  expect(await inTeam.json()).toEqual([]);
});

test("TP-01.7 a server that cannot be reached makes nothing, and the page says so", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(page.locator("[data-dashboard-first-use]")).toBeVisible();
  const failCreating = () =>
    page.route("**/api/diagrams*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );

  // Without a team the reason is in a message.
  await failCreating();
  await templateCard(page, "Blog").click();
  await expect(page.getByText(unreachable)).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/`);

  // With one it is in the dialog, which then creates the diagram once the server is back.
  await createTeam(page.request, "Shop");
  await page.reload();
  await templateCard(page, "Blog").click();
  await createButton(page).click();
  await expect(placeDialog(page).getByRole("alert")).toContainText(unreachable);
  expect(await storedNames(page)).toEqual([]);
  await page.unrouteAll({ behavior: "wait" });
  await createButton(page).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  expect(await storedNames(page)).toEqual(["Blog"]);
});

test("TP-01.7 while the teams cannot be read nothing is made, and the next choice asks again", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await createTeam(page.request, "Shop");
  await page.route("**/api/teams", (route) => route.abort());
  await page.goto("/");
  await templateCard(page, "Blog").click();
  await expect(page.getByText("The diagram was not created")).toBeVisible();
  await expect(placeDialog(page)).toHaveCount(0);
  expect(await storedNames(page)).toEqual([]);

  await page.unrouteAll({ behavior: "wait" });
  await templateCard(page, "Blog").click();
  await expect(chosenPlace(page)).toHaveText("Personal");
});

test.describe("with Reopen last diagram on, as it is by default", () => {
  test.use({
    storageState: async ({ server }, use) => {
      await use(reopenLastDiagramStorageState(server.origin));
    },
  });

  test("TP-01.3 an unchanged template's diagram is not reopened, and a changed one is", async ({
    page,
    server,
  }) => {
    await setUpThroughApi(page.request);
    await page.goto("/");
    await chooseTemplate(page, "Blog");
    await waitForCanvas(page);
    const diagramAddress = page.url();

    await page.goto("/");
    await expectCardNames(page, ["Blog"]);
    await expect(page).toHaveURL(`${server.origin}/`);

    await cardGrid(page).getByRole("link").click();
    await waitForCanvas(page);
    await renameDiagram(page, "Company blog");
    // Autosave waits 20 seconds, longer than the test does.
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => storedNames(page)).toEqual(["Company blog"]);
    await page.goto("/");
    await expect(page).toHaveURL(diagramAddress);
  });
});

test("TP-01.3 a template's diagram edited on its card counts as changed", async ({ page }) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await chooseTemplate(page, "Blog");
  await waitForCanvas(page);
  const diagramId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await page.goto("/");
  const card = cardOf(page, diagramId);
  await expect(card).toBeVisible();
  expect(await unchangedTemplateDiagrams(page)).toContain(diagramId);

  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit diagram" });
  await dialog.getByLabel("Name").fill("Company blog");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expectCardNames(page, ["Company blog"]);
  expect(await unchangedTemplateDiagrams(page)).toBeNull();
});

test("IM-12.5 the dashboard has the section Tools, and a card opens its page", async ({ page }) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(startPageTools(page).getByRole("link")).toHaveText([
    "SQL to diagram",
    "DBML to diagram",
    "SQL formatter",
    "AI prompts",
  ]);
  const addresses = await page
    .locator("a[href]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  expect(addresses.filter((address) => /design-preview|\/d\//.test(address))).toEqual([]);
  await startPageTools(page).getByRole("link", { name: "SQL formatter" }).click();
  await expect(page).toHaveURL("/tools/sql-formatter");
});

test("TP-01.1 on a phone the diagrams' cards are as wide as the page's column", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await storeDiagram(page.request, {
    name: "Orders, invoices, refunds and deliveries of every shop",
    description: "A long line on what is in it, which the card cuts after its second line",
    dialect: "postgresql",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(cardGrid(page).getByRole("article")).toHaveCount(1);
  await expectCardsInTheColumn(page);
});
