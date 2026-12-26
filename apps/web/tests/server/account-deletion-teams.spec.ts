// The dialog of deleting an account names the person's teams (TM-01.9), on the server build against
// the real binary. The page is signed in as the member; `request` holds the admin's cookie.
import type { Page } from "@playwright/test";

import { admin, member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";
import { createTeam, joinTeam, readPeople, signUpInPage } from "./team-steps";

async function openDeleteAccountDialog(page: Page) {
  await page.goto("/settings/account");
  await page
    .getByRole("region", { name: "Delete account" })
    .getByRole("button", { name: "Delete account" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("delete-account-warning")).toContainText("cannot be undone");
  await dialog.getByLabel("Password", { exact: true }).fill(member.password);
  await dialog.getByLabel("Type your email to confirm").fill(member.email);
  return dialog;
}

test("TM-01.9 the dialog names the teams that go and those that need another owner first", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpInPage(page, member);
  const ownTeamId = await createTeam(page.request, "Own drafts");
  const sharedTeamId = await createTeam(page.request, "Shared work");
  await joinTeam(page.request, request, sharedTeamId, { email: admin.email, role: "member" });

  const dialog = await openDeleteAccountDialog(page);
  await expect(dialog.getByTestId("teams-deleted-with-account")).toHaveText(
    "Teams deleted with their diagrams, since nobody else is in them: Own drafts.",
  );
  await expect(dialog.getByRole("alert")).toHaveText(
    "You are the only owner of Shared work. Make another member an owner first, or delete the team.",
  );
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await expect(deleteButton).toBeDisabled();
  expect((await page.request.get("/api/account")).status()).toBe(200);

  const people = await readPeople(page.request, sharedTeamId);
  const adminId = people.find(({ email }) => email === admin.email)?.user_id;
  const raised = await page.request.patch(`/api/teams/${sharedTeamId}/members/${adminId}`, {
    data: { role: "owner" },
  });
  expect(raised.status()).toBe(200);
  await openDeleteAccountDialog(page);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await deleteButton.click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await readPeople(request, sharedTeamId)).map(({ email }) => email)).toEqual([
    admin.email,
  ]);
  expect((await request.get(`/api/teams/${ownTeamId}`)).status()).toBe(404);
});
