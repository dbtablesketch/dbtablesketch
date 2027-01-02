// Deleting somebody's account as the instance admin (SV-10.5) on the server build against the real
// binary. The admin's page and `request` are signed in as the admin.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { openDeleteUserDialog, userRow, userSearch } from "../e2e/users-pages";
import { admin, member, openSignUpThroughApi, setUpThroughApi, signInPage } from "./account-steps";
import { expect, test } from "./server-fixture";
import { cleo, createTeam, joinTeam, readPeople, signUpInPage } from "./team-steps";

/**
 * Bea's account with three teams: she alone owns Shared work, where Cleo and the admin are, nobody else
 * is in Own drafts, and Cleo owns Second home. Answers the pages of Bea and Cleo.
 */
async function makeTeamsOfBea(
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<{ beaPage: Page; cleoPage: Page; sharedTeamId: string }> {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const openPage = async () => {
    const context = await browser.newContext({
      baseURL: origin,
      storageState: answeredStorageState(origin),
    });
    return context.newPage();
  };
  const [beaPage, cleoPage] = [await openPage(), await openPage()];
  await signUpInPage(beaPage, member);
  await signUpInPage(cleoPage, cleo);
  const bea = beaPage.request;
  const sharedTeamId = await createTeam(bea, "Shared work");
  await joinTeam(bea, cleoPage.request, sharedTeamId, { email: cleo.email, role: "member" });
  await joinTeam(bea, request, sharedTeamId, { email: admin.email, role: "member" });
  await createTeam(bea, "Own drafts");
  const secondTeamId = await createTeam(cleoPage.request, "Second home");
  await joinTeam(cleoPage.request, bea, secondTeamId, { email: member.email, role: "member" });
  return { beaPage, cleoPage, sharedTeamId };
}

test("SV-10.5 the dialog asks for a new owner and the email, and names no other team", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { beaPage, cleoPage, sharedTeamId } = await makeTeamsOfBea(request, browser, server.origin);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  const dialog = await openDeleteUserDialog(page, member.name);
  await expect(dialog.getByTestId("delete-user-warning")).toHaveText(
    "This deletes the account. It has no personal diagrams. This cannot be undone.",
  );
  await expect(dialog).toContainText("A team with its diagrams goes too");
  await expect(dialog).not.toContainText("Own drafts");
  await expect(dialog).not.toContainText("Second home");
  await expect(dialog).not.toContainText(cleo.email);
  const ownerChoice = dialog.getByLabel("New owner of Shared work");
  await expect(ownerChoice.getByRole("option")).toHaveText([
    "Choose a member",
    `${admin.name} (you)`,
    cleo.name,
  ]);
  await expectNoAxeViolationsInBothThemes(page, "the dialog of deleting an account");

  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await dialog.getByLabel("Type their email to confirm").fill(member.email);
  await expect(deleteButton).toBeDisabled();
  await ownerChoice.selectOption(cleo.name);
  await expect(deleteButton).toBeEnabled();
  await deleteButton.press("Enter");

  await expect(dialog).toHaveCount(0);
  await expect(userRow(page, member.name)).toHaveCount(0);
  await expect(userSearch(page)).toBeFocused();
  expect((await beaPage.request.get("/api/account")).status()).toBe(401);
  const people = await readPeople(cleoPage.request, sharedTeamId);
  expect(people.map(({ email, role }) => [email, role])).toEqual([
    [admin.email, "member"],
    [cleo.email, "owner"],
  ]);
});

test("SV-10.5 when the chosen owner leaves meanwhile nothing is deleted, and the teams are read again", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { beaPage, cleoPage, sharedTeamId } = await makeTeamsOfBea(request, browser, server.origin);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  const dialog = await openDeleteUserDialog(page, member.name);
  await dialog.getByLabel("Type their email to confirm").fill(member.email);
  const ownerChoice = dialog.getByLabel("New owner of Shared work");
  await ownerChoice.selectOption(cleo.name);
  const left = await cleoPage.request.delete(`/api/teams/${sharedTeamId}/members/me`);
  expect(left.status()).toBe(204);
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await deleteButton.press("Enter");

  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(ownerChoice).toHaveValue("");
  await expect(ownerChoice.getByRole("option")).toHaveText([
    "Choose a member",
    `${admin.name} (you)`,
  ]);
  await expect(deleteButton).toBeDisabled();
  expect((await beaPage.request.get("/api/account")).status()).toBe(200);

  await ownerChoice.selectOption(`${admin.name} (you)`);
  await deleteButton.press("Enter");
  await expect(dialog).toHaveCount(0);
  const people = await readPeople(request, sharedTeamId);
  expect(people.map(({ email, role }) => [email, role])).toEqual([[admin.email, "owner"]]);
});
