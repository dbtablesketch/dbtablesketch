// People and groups in Manage access against the real binary (TM-04, TM-07.3, TM-07.4). The page is
// a member of the shop's team with admin on the diagram; `request` is the team's owner.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { accessEndedBanner, endedSentences } from "../e2e/access-ended-pages";
import {
  accessChoice,
  accessDialog,
  openManageAccess,
  shareButton,
  toastText,
} from "../e2e/manage-access-pages";
import {
  accessEntry,
  accessManagers,
  addToAccess,
  checkPeopleByKeyboard,
  checkPeopleWithAxe,
  chooseLevel,
  expectPeopleFitAPhone,
  levelChoice,
  peopleSearch,
  removeAccessButton,
  searchMatches,
} from "../e2e/manage-access-people-pages";
import { expectLevelBadge, levelBadge } from "../e2e/read-only-editor-pages";
import { grantLevel, readTeamId, shareShopWithMember } from "./access-steps";
import { admin, member, openSignUpThroughApi } from "./account-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { refuseLiveConnections } from "./live-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { cleo, joinTeam, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const accessAddress = `/api/diagrams/${onlineShopId}/access`;
const ended = "You can no longer manage access to this diagram.";

/** Each entry's own level as the server holds it, by name. */
async function storedLevels(manager: APIRequestContext): Promise<Record<string, string>> {
  const answer = await manager.get(accessAddress);
  expect(answer.status()).toBe(200);
  const { people, groups } = (await answer.json()) as {
    people: { name: string; granted_level: string }[];
    groups: { name: string; level: string }[];
  };
  return Object.fromEntries([
    ...groups.map(({ name, level }) => [name, level]),
    ...people.map(({ name, granted_level }) => [name, granted_level]),
  ]);
}

/** Opens Manage access as Bea, who has admin on the shop, with Cleo in the team without a level. */
async function openAsDiagramAdmin(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<string> {
  const memberId = await shareShopWithMember(page, request, "admin");
  const cleoPage = await openVisitorPage(browser, origin);
  await signUpInPage(cleoPage, cleo);
  await joinTeam(request, cleoPage.request, await readTeamId(request), {
    email: cleo.email,
    role: "member",
  });
  await openOnlineShop(page);
  await openManageAccess(page);
  await expect(accessManagers(page)).toContainText(admin.name);
  return memberId;
}

test("TM-04.4 TM-04.5 a member and a group are found, given a level, changed and removed", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openAsDiagramAdmin(page, request, browser, server.origin);
  await expect(accessManagers(page).getByRole("button")).toHaveCount(0);
  await expect(accessEntry(page, member.name)).toContainText("Can manage access, given directly");
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription(
    "Only people with access can open it",
  );
  // Whoever is in the list already, and an email outside the team, is not found.
  for (const text of [member.email, admin.name, "stranger@example.com"]) {
    await peopleSearch(page).fill(text);
    await expect(searchMatches(page)).toHaveCount(0);
    await expect(accessDialog(page).getByText("Nobody else in the team")).toBeVisible();
  }

  await addToAccess(page, "every", "Everyone", "edit");
  await expect
    .poll(() => storedLevels(request))
    .toEqual({ Everyone: "edit", [member.name]: "admin" });
  await peopleSearch(page).fill(cleo.email);
  await expect(searchMatches(page)).toContainText("Can edit, from Everyone");
  await addToAccess(page, cleo.email, cleo.name, "view");
  const cleoEntry = accessEntry(page, cleo.name);
  await expect(cleoEntry).toContainText("Still can edit, from Everyone.");
  await expect(levelChoice(page, cleo.name, "view")).toHaveAccessibleDescription(
    "Still can edit, from Everyone.",
  );
  await expect.poll(async () => (await storedLevels(request))[cleo.name]).toBe("view");

  await chooseLevel(page, cleo.name, "view", "manage access");
  await expect(cleoEntry).toContainText("Can manage access, given directly");
  await expect.poll(async () => (await storedLevels(request))[cleo.name]).toBe("admin");
  await chooseLevel(page, cleo.name, "manage access", "comment");
  await expect(cleoEntry).toContainText("Still can edit, from Everyone.");

  await removeAccessButton(page, "Everyone").click();
  await expect(accessEntry(page, "Everyone")).toHaveCount(0);
  await expect(cleoEntry).toContainText("Can comment, given directly");
  await removeAccessButton(page, cleo.name).click();
  await expect(cleoEntry).toHaveCount(0);
  await expect.poll(() => storedLevels(request)).toEqual({ [member.name]: "admin" });
});

test("TM-04.4 a request that fails puts the entry back and says why", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openAsDiagramAdmin(page, request, browser, server.origin);
  await addToAccess(page, "cleo", cleo.name, "comment");
  await expect.poll(async () => (await storedLevels(request))[cleo.name]).toBe("comment");
  const isGrant = (url: URL) => url.pathname.startsWith(`${accessAddress}/users/`);
  await page.route(isGrant, (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: "internal", message: "Something went wrong here." } },
    }),
  );
  await chooseLevel(page, cleo.name, "comment", "edit");
  await expect(toastText(page, "The access was not changed").first()).toBeVisible();
  await expect(toastText(page, "Something went wrong here.").first()).toBeVisible();
  await expect(levelChoice(page, cleo.name, "comment")).toBeVisible();
  const refusedRemoval = page.waitForResponse((response) => isGrant(new URL(response.url())));
  await removeAccessButton(page, cleo.name).click();
  expect((await refusedRemoval).status()).toBe(500);
  await expect(levelChoice(page, cleo.name, "comment")).toBeVisible();
  expect((await storedLevels(request))[cleo.name]).toBe("comment");
});

test("TM-04.7 people and groups work by keyboard, and they fit a phone", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openAsDiagramAdmin(page, request, browser, server.origin);
  await checkPeopleByKeyboard(page, cleo.name);
  await expectPeopleFitAPhone(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`TM-04.7 axe finds nothing on people and groups, ${colorScheme}`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    await openAsDiagramAdmin(page, request, browser, server.origin);
    await checkPeopleWithAxe(page, colorScheme, "e", {
      name: member.name,
      level: "manage access",
    });
  });
}

test("TM-07.3 removing one's own access is asked first, and then the editor is over", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openAsDiagramAdmin(page, request, browser, server.origin);
  const question = page.getByRole("dialog", { name: "Remove your own access?" });
  await removeAccessButton(page, member.name).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(removeAccessButton(page, member.name)).toBeFocused();
  expect(await storedLevels(request)).toEqual({ [member.name]: "admin" });

  await removeAccessButton(page, member.name).click();
  await question.getByRole("button", { name: "Remove my access" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(toastText(page, ended)).toBeVisible();
  await expect(accessEndedBanner(page)).toContainText(endedSentences.gone);
  // Everything was saved, so nothing is said to be only on this screen.
  await expect(accessEndedBanner(page)).not.toContainText("were not saved");
  await expect(shareButton(page)).toHaveCount(0);
  expect(await storedLevels(request)).toEqual({});
});

for (const levelLeft of ["edit", "view"] as const) {
  test(`TM-07.4 with ${levelLeft} left a change is refused, and Manage access closes`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    // With a connection it closes before anything can be refused (live-access.spec.ts).
    await refuseLiveConnections(page);
    const memberId = await openAsDiagramAdmin(page, request, browser, server.origin);
    // The page asks for the list again after each change. A refusal of that closes the dialog too, so
    // the level stays until the list is there.
    const listAgain = page.waitForResponse(
      (response) =>
        response.request().method() === "GET" && new URL(response.url()).pathname === accessAddress,
    );
    await addToAccess(page, "cleo", cleo.name, "comment");
    await listAgain;
    expect((await storedLevels(request))[cleo.name]).toBe("comment");
    await grantLevel(request, memberId, levelLeft);

    await chooseLevel(page, cleo.name, "comment", "edit");
    await expect(accessDialog(page)).toHaveCount(0);
    await expect(toastText(page, ended)).toBeVisible();
    expect((await storedLevels(request))[cleo.name]).toBe("comment");
    if (levelLeft === "view") {
      await expectLevelBadge(page, "View only");
      await expect(accessEndedBanner(page)).toContainText(endedSentences.lowered);
    } else {
      await expect(levelBadge(page)).toHaveCount(0);
      await expect(accessEndedBanner(page)).toHaveCount(0);
    }
    await shareButton(page).click();
    await expect(page.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Manage access" })).toHaveCount(0);
  });
}

test("TM-07.4 a refused visibility closes Manage access too", async ({
  page,
  request,
  browser,
  server,
}) => {
  await refuseLiveConnections(page);
  const memberId = await openAsDiagramAdmin(page, request, browser, server.origin);
  await grantLevel(request, memberId, "edit");
  await accessChoice(page, "Public").click();
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(toastText(page, ended)).toBeVisible();
  const stored = await request.get(`/api/diagrams/${onlineShopId}`);
  expect(await stored.json()).toMatchObject({ visibility: "private" });
});

test("TM-04.3 TM-06.5 a guest on a personal diagram can only view or comment, and Private says so", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openSignUpThroughApi(page.request, true);
  const guestPage = await openVisitorPage(browser, server.origin);
  await signUpInPage(guestPage, cleo);
  const invited = await page.request.post(`/api/diagrams/${onlineShopId}/invitations`, {
    data: { email: cleo.email, level: "view" },
  });
  expect(invited.status()).toBe(201);
  const { link } = (await invited.json()) as { link: string };
  const accepted = await guestPage.request.post("/api/invitations/accept", {
    data: { token: new URL(link).hash.slice(1) },
  });
  expect(accepted.status()).toBe(200);

  await openOnlineShop(page);
  await openManageAccess(page);
  await expect(accessManagers(page)).toContainText("Owns this diagram");
  await expect(peopleSearch(page)).toHaveCount(0);
  await expect(accessEntry(page, cleo.name)).toContainText("Guest");
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription(
    "Only people with access can open it",
  );
  await levelChoice(page, cleo.name, "view").click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Can view", "Can comment"]);
  await page.getByRole("menuitemradio", { name: "Can comment" }).click();
  await expect.poll(() => storedLevels(page.request)).toEqual({ [cleo.name]: "comment" });
  await removeAccessButton(page, cleo.name).click();
  await expect(accessEntry(page, cleo.name)).toHaveCount(0);
  await expect(accessChoice(page, "Private")).toHaveAccessibleDescription("Only you can open it");
});
