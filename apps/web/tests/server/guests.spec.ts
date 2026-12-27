// Guests against the real binary (TM-06): from the invitation in Manage access through /invite to the
// diagram and Shared with me, and out again. The page is the diagram's admin; the guest has a browser
// of their own. The rules themselves have their Rust tests.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import {
  checkGuestsWithAxe,
  checkRefusedEmail,
  guestInvitation,
  guestsHeading,
  inviteGuest,
  revokeButton,
} from "../e2e/manage-access-guests-pages";
import { accessDialog, openManageAccess } from "../e2e/manage-access-pages";
import {
  accessEntry,
  chooseLevel,
  expectPeopleFitAPhone,
  levelChoice,
  removeAccessButton,
} from "../e2e/manage-access-people-pages";
import { expectLevelBadge } from "../e2e/read-only-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { admin, openSignUpThroughApi, placesKeeping, setUpThroughApi } from "./account-steps";
import { cardOf, storeDiagram } from "./dashboard-pages";
import { onlineShopId, onlineShopText, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { invitationDetail, recordAddresses } from "./team-invitation-steps";
import { cleo, createTeam, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const tokenOf = (link: string) => new URL(link).hash.slice(1);
const openDiagramButton = (page: Page) => page.getByRole("button", { name: "Open the diagram" });
const notWorking = (page: Page) => page.getByText("This invitation does not work.");

/** The status of the guest's next request for the diagram. */
async function statusFor(request: APIRequestContext, diagramId = onlineShopId): Promise<number> {
  return (await request.get(`/api/diagrams/${diagramId}`)).status();
}

/** Makes Cleo a guest of the diagram through the API, in a browser of their own. */
async function makeGuest(
  owner: APIRequestContext,
  guestPage: Page,
  diagramId: string,
  level: "view" | "comment",
): Promise<void> {
  const invited = await owner.post(`/api/diagrams/${diagramId}/invitations`, {
    data: { email: cleo.email, level },
  });
  expect(invited.status()).toBe(201);
  const { link } = (await invited.json()) as { link: string };
  const accepted = await guestPage.request.post("/api/invitations/accept", {
    data: { token: tokenOf(link) },
  });
  expect(accepted.status()).toBe(200);
}

/** The admin's Orders and Billing, with Cleo as a guest who may comment on one and view the other. */
async function shareTwoDiagrams(
  owner: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<{ guestPage: Page; ordersId: string; billingId: string }> {
  await setUpThroughApi(owner);
  await openSignUpThroughApi(owner, true);
  const ordersId = await storeDiagram(owner, { name: "Orders", tableCount: 2 });
  const billingId = await storeDiagram(owner, { name: "Billing", tableCount: 1 });
  const guestPage = await openVisitorPage(browser, origin);
  await signUpInPage(guestPage, cleo);
  await makeGuest(owner, guestPage, ordersId, "comment");
  await makeGuest(owner, guestPage, billingId, "view");
  return { guestPage, ordersId, billingId };
}

async function chooseInCardMenu(page: Page, diagramId: string, name: string): Promise<void> {
  await cardOf(page, diagramId).hover();
  await cardOf(page, diagramId).getByRole("button", { name: "Diagram actions" }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

test("TM-06.1 TM-06.2 TM-06.5 a person without an account is invited, opens the diagram, and is removed", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  await openManageAccess(page);
  await checkRefusedEmail(page);
  const link = await inviteGuest(page, cleo.email, "Can comment");
  expect(link).toMatch(new RegExp(`^${server.origin}/invite#.+`));
  await expect(guestInvitation(page, cleo.email)).toContainText(
    `Invited: can comment, by ${admin.name}, until`,
  );

  const guestPage = await openVisitorPage(browser, server.origin);
  const addresses = recordAddresses(guestPage);
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { name: "Open Online shop" })).toBeVisible();
  await expect(guestPage).toHaveURL(`${server.origin}/invite`);
  await expect.poll(() => placesKeeping(guestPage, tokenOf(link))).toEqual(["session storage"]);
  await expect(invitationDetail(guestPage, "Diagram")).toHaveText("Online shop");
  await expect(invitationDetail(guestPage, "Invited by")).toHaveText(admin.name);
  await expect(invitationDetail(guestPage, "Access")).toHaveText("Can comment");
  await expect(invitationDetail(guestPage, "Invited email")).toHaveText(cleo.email);
  // Public sign-up is closed on a new instance; the invitation makes the account.
  await guestPage.getByRole("button", { name: "Create account" }).click();
  await guestPage.getByLabel("Name").fill(cleo.name);
  await guestPage.getByLabel("Password").fill(cleo.password);
  await guestPage.keyboard.press("Enter");
  await expect(openDiagramButton(guestPage)).toBeVisible();
  expect(await statusFor(guestPage.request)).toBe(404);
  await openDiagramButton(guestPage).click();
  await expect(guestPage).toHaveURL(`${server.origin}/d/${onlineShopId}`);
  await expect(guestPage.getByTestId("editor-title")).toHaveText("Online shop");
  await expectLevelBadge(guestPage, "Can comment");
  expect(await placesKeeping(guestPage, tokenOf(link))).toEqual([]);
  expect(addresses).toContain(`${server.origin}/api/invitations/accept`);
  expect(addresses.filter((address) => address.includes(tokenOf(link)))).toEqual([]);

  // The list is read when Manage access opens.
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await openManageAccess(page);
  await expect(accessEntry(page, cleo.name)).toContainText("Can comment, given directly");
  await expect(guestInvitation(page, cleo.email)).toHaveCount(0);
  await chooseLevel(page, cleo.name, "comment", "view");
  await expect(levelChoice(page, cleo.name, "view")).toBeVisible();
  await expect
    .poll(async () => {
      const answer = await guestPage.request.get(`/api/diagrams/${onlineShopId}`);
      return ((await answer.json()) as { access: string }).access;
    })
    .toBe("view");
  await guestPage.reload();
  await expectLevelBadge(guestPage, "View only");

  await removeAccessButton(page, cleo.name).click();
  await expect(accessEntry(page, cleo.name)).toHaveCount(0);
  await expect(guestsHeading(page)).toBeFocused();
  await expect.poll(() => statusFor(guestPage.request)).toBe(404);
  await guestPage.goto(link);
  await expect(notWorking(guestPage)).toBeVisible();
});

test("TM-06.2 TM-06.3 with an account the guest signs in first, and no screen names the team", async ({
  page,
  browser,
  server,
}) => {
  await setUpThroughApi(page.request);
  await openSignUpThroughApi(page.request, true);
  const teamId = await createTeam(page.request, "Secret crew");
  const created = await page.request.post(`/api/diagrams?team_id=${teamId}`, {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  const guestPage = await openVisitorPage(browser, server.origin);
  await signUpInPage(guestPage, cleo);
  expect((await guestPage.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await openOnlineShop(page);
  await openManageAccess(page);
  const link = await inviteGuest(page, cleo.email, "Can view");
  const addresses = recordAddresses(guestPage);
  const expectNoTeam = () => expect(guestPage.locator("body")).not.toContainText("Secret crew");

  await guestPage.setViewportSize({ width: 360, height: 700 });
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { name: "Open Online shop" })).toBeVisible();
  await expectNoTeam();
  expect(await guestPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    360,
  );
  await expectNoAxeViolationsInBothThemes(guestPage, "the invitation to a diagram");
  await guestPage.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(guestPage).toHaveURL(`${server.origin}/login?next=%2Finvite`);
  await guestPage.getByLabel("Email").fill(cleo.email);
  await guestPage.getByLabel("Password").fill(cleo.password);
  await guestPage.keyboard.press("Enter");
  await openDiagramButton(guestPage).click();
  await expect(guestPage).toHaveURL(`${server.origin}/d/${onlineShopId}`);
  await guestPage.setViewportSize({ width: 1600, height: 1000 });
  await expectLevelBadge(guestPage, "View only");
  await expectNoTeam();
  expect(addresses.filter((address) => address.includes(tokenOf(link)))).toEqual([]);

  await guestPage.goto("/?shared=true");
  await expect(cardOf(guestPage, onlineShopId)).toBeVisible();
  await expectNoTeam();
});

test("TM-06.5 a revoked invitation opens nothing, and a refused Revoke puts it back", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  await openManageAccess(page);
  const link = await inviteGuest(page, cleo.email, "Can view");
  const isInvitation = (url: URL) => url.pathname.includes("/invitations/");
  await page.route(isInvitation, (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: "internal", message: "Something went wrong here." } },
    }),
  );
  await revokeButton(page, cleo.email).click();
  await expect(page.getByText("Something went wrong here.").first()).toBeVisible();
  await expect(guestInvitation(page, cleo.email)).toBeVisible();
  await page.unroute(isInvitation);

  // The link pasted into the address of the open page.
  const guestPage = await openVisitorPage(browser, server.origin);
  await guestPage.goto("/invite");
  await expect(notWorking(guestPage)).toBeVisible();
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { name: "Open Online shop" })).toBeVisible();
  await expect(guestPage).toHaveURL(`${server.origin}/invite`);
  await expect.poll(() => placesKeeping(guestPage, tokenOf(link))).toEqual(["session storage"]);

  await revokeButton(page, cleo.email).click();
  await expect(guestInvitation(page, cleo.email)).toHaveCount(0);
  await expect(guestsHeading(page)).toBeFocused();
  await expect(async () => {
    await guestPage.goto("about:blank");
    await guestPage.goto(link);
    await expect(notWorking(guestPage)).toBeVisible({ timeout: 2000 });
  }).toPass();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`TM-06.1 axe finds nothing on the guests in Manage access, which fit a phone, ${colorScheme}`, async ({
    page,
  }) => {
    await storeOnlineShop(page);
    await openOnlineShop(page);
    await openManageAccess(page);
    await inviteGuest(page, "somebody.with.a.long.address@example.com", "Can view");
    await checkGuestsWithAxe(page, colorScheme);
    await expectPeopleFitAPhone(page);
  });
}

test("TM-06.4 a guest's diagrams are under Shared with me, to star, export and copy", async ({
  request,
  browser,
  server,
}) => {
  const { guestPage, ordersId, billingId } = await shareTwoDiagrams(
    request,
    browser,
    server.origin,
  );
  await guestPage.goto("/");
  await guestPage.locator("[data-place-switcher]").click();
  await guestPage.getByRole("menuitemradio", { name: "Shared with me" }).click();
  await expect(guestPage).toHaveURL(`${server.origin}/?shared=true`);
  const levelOf = (diagramId: string) =>
    cardOf(guestPage, diagramId).locator("[data-diagram-level]");
  await expect(levelOf(ordersId)).toHaveText("Can comment");
  await expect(levelOf(billingId)).toHaveText("View only");
  await expectNoAxeViolationsInBothThemes(guestPage, "Shared with me");

  await cardOf(guestPage, ordersId).hover();
  const starred = guestPage.waitForResponse((response) => response.url().endsWith("/favorite"));
  await cardOf(guestPage, ordersId).getByRole("button", { name: "Add to favorites" }).click();
  expect((await starred).ok()).toBe(true);

  await cardOf(guestPage, ordersId).getByRole("button", { name: "Diagram actions" }).click();
  await expect(guestPage.getByRole("menuitem")).toHaveText([
    "Open",
    "Open in a new tab",
    "Make a copy",
    "Leave",
  ]);
  await guestPage.getByRole("menuitem", { name: "Make a copy" }).click();
  const copyDialog = guestPage.getByRole("dialog", { name: "Make a copy" });
  await copyDialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(guestPage.getByText("Copy made and saved in Personal")).toBeVisible();
  const personal = await guestPage.request.get("/api/diagrams");
  expect(((await personal.json()) as { name: string }[]).map(({ name }) => name)).toEqual([
    "Copy of Orders",
  ]);

  await cardOf(guestPage, billingId).locator("[data-diagram-link]").click();
  await expect(guestPage.getByTestId("editor-title")).toHaveText("Billing");
  await guestPage.keyboard.press("ControlOrMeta+e");
  const exportDialog = guestPage.getByRole("dialog", { name: /Export/ });
  // The dialog opens at PostgreSQL, and the diagram is MySQL.
  await exportDialog.getByText("MySQL", { exact: true }).click();
  const downloading = guestPage.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  expect((await downloading).suggestedFilename()).toMatch(/^billing/i);
});

test("TM-06.4 Leave asks first, stays when it fails, and ends the guest's own access", async ({
  request,
  browser,
  server,
}) => {
  const { guestPage, ordersId, billingId } = await shareTwoDiagrams(
    request,
    browser,
    server.origin,
  );
  await guestPage.goto("/?shared=true");
  const question = guestPage.getByRole("dialog", { name: "Leave Orders?" });
  const menuButton = cardOf(guestPage, ordersId).getByRole("button", { name: "Diagram actions" });
  await chooseInCardMenu(guestPage, ordersId, "Leave");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  expect(await statusFor(guestPage.request, ordersId)).toBe(200);

  const isLeaving = (url: URL) => url.pathname.endsWith("/access/me");
  await guestPage.route(isLeaving, (route) => route.abort());
  await chooseInCardMenu(guestPage, ordersId, "Leave");
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(guestPage.getByText("You did not leave the diagram").first()).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(cardOf(guestPage, ordersId)).toBeVisible();
  await expect(menuButton).toBeFocused();
  await guestPage.unroute(isLeaving);

  await chooseInCardMenu(guestPage, ordersId, "Leave");
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(cardOf(guestPage, ordersId)).toHaveCount(0);
  await expect(guestPage.getByText("You left Orders.").first()).toBeVisible();
  await expect(guestPage.locator("[data-place-switcher]")).toBeFocused();
  await expect(cardOf(guestPage, billingId)).toBeVisible();
  expect(await statusFor(guestPage.request, ordersId)).toBe(404);
  const again = await guestPage.request.delete(`/api/diagrams/${ordersId}/access/me`);
  expect(again.status()).toBe(404);

  // Whoever is no guest cannot leave.
  const ownerLeaves = await request.delete(`/api/diagrams/${billingId}/access/me`);
  expect(ownerLeaves.status()).toBe(403);
  expect(await statusFor(request, billingId)).toBe(200);

  await chooseInCardMenu(guestPage, billingId, "Leave");
  await guestPage
    .getByRole("dialog", { name: "Leave Billing?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await expect(guestPage.getByText("Nothing is shared with you.")).toBeVisible();
  await guestPage.reload();
  await expect(guestPage).toHaveURL(`${server.origin}/`);
  await expect(guestPage.locator("[data-place-switcher]")).toHaveText(/Personal/);
});
