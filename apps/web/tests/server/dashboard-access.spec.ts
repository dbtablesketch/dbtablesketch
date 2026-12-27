// The dashboard's cards by level (TM-03.6), and Open in editor on the shared view for whoever has one,
// against the real binary. The page is a member of the shop's team; `request` is the team's owner.
import type { Locator, Page } from "@playwright/test";

import {
  expectNoAxeViolationsInBothThemes,
  expectSharedView,
  openInEditor,
} from "../e2e/shared-view-pages";
import {
  grantLevel,
  readTeamId,
  removeLevel,
  shareShopWithMember,
  type Level,
} from "./access-steps";
import { cardOf, storeDiagram } from "./dashboard-pages";
import { onlineShopId, storedDiagram } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

const shopCard = (page: Page) => cardOf(page, onlineShopId);
const levelOnCard = (page: Page) => shopCard(page).locator("[data-diagram-level]");

async function openTeamDashboard(page: Page): Promise<void> {
  await page.goto(`/?team=${await readTeamId(page.request)}`);
  await expect(shopCard(page)).toBeVisible();
}

async function openCardMenu(page: Page, card: Locator): Promise<void> {
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
}

const looking = ["Open", "Open in a new tab", "Make a copy"];
const cardsByLevel: { level: Level; words: string | null; menuItems: string[] }[] = [
  { level: "view", words: "View only", menuItems: looking },
  { level: "comment", words: "Can comment", menuItems: looking },
  { level: "edit", words: null, menuItems: ["Open", "Open in a new tab", "Edit", "Make a copy"] },
  {
    level: "admin",
    words: null,
    menuItems: ["Open", "Open in a new tab", "Edit", "Make a copy", "Delete"],
  },
];

for (const { level, words, menuItems } of cardsByLevel) {
  test(`TM-03.6 with ${level} the card says what it is and its menu has what is allowed`, async ({
    page,
    request,
  }) => {
    await shareShopWithMember(page, request, level);
    await openTeamDashboard(page);
    await expect(levelOnCard(page)).toHaveText(words === null ? [] : [words]);
    if (words !== null) {
      await expect(
        shopCard(page).getByRole("link", { name: new RegExp(words, "i") }),
      ).toBeVisible();
      await expectNoAxeViolationsInBothThemes(page, `the dashboard with ${level}`);
    }
    await openCardMenu(page, shopCard(page));
    await expect(page.getByRole("menuitem")).toHaveText(menuItems);
  });
}

test("TM-03.6 a copy cannot be added into a diagram below edit", async ({ page, request }) => {
  await shareShopWithMember(page, request, "view");
  const teamId = await readTeamId(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders", tableCount: 1 }, teamId);
  const billingId = await storeDiagram(page.request, { name: "Billing", tableCount: 1 }, teamId);
  await openTeamDashboard(page);
  await openCardMenu(page, cardOf(page, ordersId));
  await page.getByRole("menuitem", { name: "Make a copy" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a copy" });
  await dialog.getByText("Add to a saved diagram").click();
  await expect(dialog).toContainText("Billing");
  await expect(dialog).not.toContainText("Online shop");
  await page.keyboard.press("Escape");

  // The editor's own list leaves it out too.
  await page.goto(`/d/${billingId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Billing");
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Make a copy/ }).click();
  await dialog.getByText("Add to a saved diagram").click();
  await expect(dialog).toContainText("Orders");
  await expect(dialog).not.toContainText("Online shop");
});

test("TM-03.6 a card whose access ended says so when used, and goes with the next reload", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "admin");
  await openTeamDashboard(page);
  await removeLevel(request, memberId);

  const ended = page.getByText("You no longer have access to this diagram", { exact: false });
  await shopCard(page).hover();
  await shopCard(page).getByRole("button", { name: "Add to favorites" }).click();
  await expect(ended).toBeVisible();

  await openCardMenu(page, shopCard(page));
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit diagram" });
  await editDialog.getByRole("textbox", { name: "Name" }).fill("Corner shop");
  await editDialog.getByRole("button", { name: "Save" }).click();
  await expect(editDialog).toContainText("You no longer have access to this diagram");
  await page.keyboard.press("Escape");
  await expect(editDialog).toHaveCount(0);

  await shopCard(page).locator("[data-diagram-link]").click();
  await expect(
    page.getByText("you may no longer have access to it", { exact: false }),
  ).toBeVisible();

  await page.goto(`/?team=${await readTeamId(page.request)}`);
  await expect(page.getByText("No diagrams yet")).toBeVisible();
  await expect(shopCard(page)).toHaveCount(0);
  const stored = await request.get(`/api/diagrams/${onlineShopId}`);
  expect(await stored.json()).toMatchObject({ revision: 1, document: { name: "Online shop" } });
});

test("TM-03.6 a card whose level was lowered says so when used", async ({ page, request }) => {
  const memberId = await shareShopWithMember(page, request, "admin");
  await openTeamDashboard(page);
  await grantLevel(request, memberId, "view");

  await openCardMenu(page, shopCard(page));
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(
    page.getByText("Your access to this diagram has changed", { exact: false }),
  ).toBeVisible();
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  await page.reload();
  await expect(levelOnCard(page)).toHaveText("View only");
});

test("TM-03.6 SH-01.6 Open in editor on the shared view shows for every level, and for nobody without one", async ({
  page,
  request,
  browser,
  server,
}) => {
  const memberId = await shareShopWithMember(page, request, "view");
  const shareId = await shareOnlineShop(request);
  for (const level of ["view", "comment", "edit", "admin"] as const) {
    await grantLevel(request, memberId, level);
    await page.goto(`/s/${shareId}`);
    await expectSharedView(page, "Online shop");
    await expect(openInEditor(page)).toHaveAttribute("href", `/d/${onlineShopId}`);
  }

  // Somebody signed in who is not in the team, and the member once their level is gone.
  const stranger = await openVisitorPage(browser, server.origin);
  await signUpInPage(stranger, cleo);
  await removeLevel(request, memberId);
  for (const visitor of [stranger, page]) {
    const levelAnswer = visitor.waitForResponse(
      (response) => response.request().method() === "HEAD",
    );
    await visitor.goto(`/s/${shareId}`);
    await expectSharedView(visitor, "Online shop");
    expect((await levelAnswer).status()).toBe(404);
    await expect(openInEditor(visitor)).toHaveCount(0);
  }
});
