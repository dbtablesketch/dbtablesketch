// /settings/users of the server build against the real binary (SV-10). What the requests answer and who
// may send them have their Rust tests.
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { expectNoSidewaysScrolling } from "../e2e/team-groups-pages";
import {
  askByKeyboard,
  changeUserByKeyboard,
  reachEndOf500ByKeyboard,
  userCount,
  userMenuButton,
  userRow,
  userRows,
  userSearch,
} from "../e2e/users-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { expect, test } from "./server-fixture";

const usersLink = (page: Page) =>
  page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Users" });

/** The admin's page, and the member's in a browser of its own; `request` is the admin's too. */
async function openTwoBrowsers(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<Page> {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const memberContext = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
  });
  const memberPage = await memberContext.newPage();
  await signUpMemberInPage(memberPage);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  await expect(userRows(page)).toHaveCount(2);
  return memberPage;
}

/** Writes accounts straight into the database: making each by its own request takes minutes. */
function insertPeople(dataFolder: string, count: number): void {
  const database = new DatabaseSync(join(dataFolder, "dbtablesketch.sqlite3"));
  database.exec("PRAGMA busy_timeout = 5000");
  database
    .prepare(
      `WITH RECURSIVE numbers(number) AS
         (SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < ?)
       INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at)
       SELECT '0193b8a0-0000-7000-9000-' || (100000000000 + number), 'Person ' || (1000 + number),
         'person' || number || '@example.com', 'none', 'member', admin.created_at, admin.updated_at
       FROM numbers, (SELECT created_at, updated_at FROM users WHERE role = 'admin') AS admin`,
    )
    .run(count);
  database.close();
}

test("SV-10.6 the admin goes through 500 accounts by keyboard with fewer than 60 in the page", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  insertPeople(server.dataFolder, 499);
  await signInPage(page, admin);
  await page.goto("/settings/account");
  await usersLink(page).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/settings/users`);
  await expect(userCount(page)).toHaveText("50 accounts loaded, more follow.");
  await reachEndOf500ByKeyboard(page, {
    first: admin.name,
    second: "Person 1001",
    last: "Person 1499",
  });

  await userSearch(page).focus();
  await page.keyboard.type("person321@");
  await expect(userRows(page)).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(userMenuButton(page, "Person 1321")).toBeFocused();
  await changeUserByKeyboard(page, "Person 1321", "Suspend");
  await expect(userRow(page, "Person 1321")).toContainText("Suspended");
  await expect(userMenuButton(page, "Person 1321")).toBeFocused();
  // Neither the search nor the name goes into the address.
  await expect(page).toHaveURL(`${server.origin}/settings/users`);
});

test("SV-10.6 axe finds nothing on the page, its menu and its question, and it fits a phone", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  insertPeople(server.dataFolder, 499);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  await expect(userRow(page, "Person 1001")).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "/settings/users");
  await userMenuButton(page, admin.name).press("Enter");
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await expectNoAxeViolationsInBothThemes(page, "the menu of an account", true);
  await page.keyboard.press("Escape");
  await askByKeyboard(page, "Person 1001", "Suspend");
  await expectNoAxeViolationsInBothThemes(page, "the question before suspending");
  await page.keyboard.press("Escape");
  await expect(userMenuButton(page, "Person 1001")).toBeFocused();
  await page.setViewportSize({ width: 360, height: 700 });
  await expectNoSidewaysScrolling(page);
});

test("SV-10.6 a member sees no Users and is sent from the page to their account", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  await page.goto("/settings/users");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(usersLink(page)).toHaveCount(0);
});

test("SV-10.3 a suspended person's next request leads to /login, which says why they stay out", async ({
  page,
  request,
  browser,
  server,
}) => {
  const memberPage = await openTwoBrowsers(page, request, browser, server.origin);
  await memberPage.goto("/settings/account");
  await memberPage.getByLabel("Name", { exact: true }).fill("Bea Renamed");

  await changeUserByKeyboard(page, member.name, "Suspend");
  await expect(userRow(page, member.name)).toContainText("Suspended");

  await memberPage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(memberPage).toHaveURL(/\/login\?next=/);
  const signIn = async (password: string) => {
    await memberPage.getByLabel("Email", { exact: true }).fill(member.email);
    await memberPage.getByLabel("Password", { exact: true }).fill(password);
    await memberPage.getByRole("button", { name: "Sign in", exact: true }).click();
  };
  const problem = memberPage.getByTestId("form-problem");
  await signIn("wrong horse ".repeat(2));
  await expect(problem).toHaveText("Email or password is incorrect.");
  await signIn(member.password);
  await expect(problem).toHaveText("This account is suspended. Ask the admin of this instance.");

  await changeUserByKeyboard(page, member.name, "Unsuspend");
  await expect(userRow(page, member.name)).not.toContainText("Suspended");
  await signIn(member.password);
  await expect(memberPage).toHaveURL(`${server.origin}/settings/account`);
  await expect(memberPage.getByLabel("Name", { exact: true })).toHaveValue(member.name);
});

test("SV-10.4 the last admin stays one until there is another, and then can give it up", async ({
  page,
  request,
  browser,
  server,
}) => {
  const memberPage = await openTwoBrowsers(page, request, browser, server.origin);
  await userMenuButton(page, admin.name).press("Enter");
  await expect(page.getByRole("menuitem", { name: "Remove as admin" })).toContainText(
    "You are the last admin. Make somebody else an admin first.",
  );
  await page.keyboard.press("Escape");

  await changeUserByKeyboard(page, member.name, "Make admin");
  await expect(userRow(page, member.name)).toContainText("Admin");
  // The row says it before the dialog closes, which then gives the focus back: a key pressed sooner goes
  // to the dialog or to this account.
  await expect(userMenuButton(page, member.name)).toBeFocused();
  await changeUserByKeyboard(page, admin.name, "Remove as admin");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(usersLink(page)).toHaveCount(0);

  await memberPage.goto("/settings/users");
  await expect(userRow(memberPage, admin.name)).not.toContainText("(you)");
  await userMenuButton(memberPage, admin.name).press("Enter");
  await expect(memberPage.getByRole("menuitem", { name: "Make admin" })).toBeVisible();
});

for (const order of ["before", "after"] as const) {
  test(`SV-10.4 a change of an account that is gone says so, and the list is read again ${order} the dialog closes`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    await openTwoBrowsers(page, request, browser, server.origin);
    await askByKeyboard(page, member.name, "Suspend");
    const listed = await request.get(`/api/instance/users?search=${member.email}`);
    const { users } = (await listed.json()) as { users: { id: string }[] };
    const deleted = await request.delete(`/api/instance/users/${users[0]!.id}`, {
      data: { confirmation: member.email },
    });
    expect(deleted.status()).toBe(204);

    const answer = Promise.withResolvers<void>();
    await page.route(
      (address) => address.pathname === "/api/instance/users",
      async (route) => {
        await answer.promise;
        await route.continue();
      },
    );
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Suspend" }).press("Enter");
    await expect(dialog.getByRole("alert")).toHaveText("There is no such account.");
    await expect(dialog.getByRole("button", { name: "Suspend" })).toHaveCount(0);
    if (order === "before") {
      answer.resolve();
      await expect(userCount(page)).toHaveText("1 account, no more.");
    }
    await dialog.getByRole("button", { name: "Close" }).first().press("Enter");
    await expect(dialog).toHaveCount(0);
    if (order === "after") {
      await expect(userMenuButton(page, member.name)).toBeFocused();
      answer.resolve();
    }
    await expect(userRows(page)).toHaveCount(1);
    await expect(userSearch(page)).toBeFocused();
  });
}
