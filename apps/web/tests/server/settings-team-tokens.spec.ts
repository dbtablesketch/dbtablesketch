// The API tokens of a team at /settings/teams/<team id>/tokens (AP-01.7, AP-01.8), against the real binary.
// No assertion prints a token.
import { expectNoSidewaysScroll } from "../e2e/invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { member, signInPage } from "./account-steps";
import {
  dialog,
  makeTeamTokenThroughApi,
  statusForProgram,
  tokenRow,
  tokenRows,
  waitUntilStill,
} from "./api-token-steps";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { cleo, createTeam, makeTeamOfThree } from "./team-steps";

test("AP-01.7 AP-01.8 an admin finds the team's tokens and revokes another person's by keyboard", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const ofCleo = await makeTeamTokenThroughApi(page.request, teamId, "Backup", cleo.password);
  await signInPage(page, member);
  const ofBea = await makeTeamTokenThroughApi(page.request, teamId, "Report", member.password);
  await signInPage(page, cleo);

  await page.goto(`/settings/teams/${teamId}`);
  await page.getByRole("link", { name: "See the API tokens" }).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/settings/teams/${teamId}/tokens`);
  await expect(page).toHaveTitle(new RegExp(`^API tokens, ${teamName} `));
  await expect(tokenRows(page)).toHaveCount(2);
  await expect(tokenRow(page, "Report")).toContainText(member.name);
  await expect(tokenRow(page, "Report")).toContainText(`Ends in ${ofBea.slice(-4)}`);
  await expect(tokenRow(page, "Report")).toContainText("Never used");
  await expect(tokenRow(page, "Backup")).toContainText(`${cleo.name} (you)`);
  const pageText = await page.content();
  expect([ofBea, ofCleo].some((tokenText) => pageText.includes(tokenText))).toBe(false);
  await expectNoAxeViolationsInBothThemes(page, "the tokens of a team");
  await page.setViewportSize({ width: 320, height: 700 });
  await expectNoSidewaysScroll(page);

  const revoke = page.getByRole("button", { name: `Revoke Report of ${member.name}` });
  await revoke.press("Enter");
  await expect(dialog(page)).toContainText(`This token of ${member.name} ends in`);
  await waitUntilStill(page);
  await expectNoAxeViolationsInBothThemes(page, "the question before revoking");
  await page.keyboard.press("Escape");
  await expect(revoke).toBeFocused();
  expect(await statusForProgram(server.origin, ofBea)).toBe(200);

  await revoke.press("Enter");
  await dialog(page).getByRole("button", { name: "Revoke" }).press("Enter");
  await expect(page.getByTestId("token-revoked")).toHaveText("Report is revoked.");
  await expect(tokenRows(page)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "API tokens" })).toBeFocused();
  expect(await statusForProgram(server.origin, ofBea)).toBe(401);
  expect(await statusForProgram(server.origin, ofCleo)).toBe(200);
});

test("AP-01.7 a member finds no way to the team's tokens, and whoever is outside no team", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const otherTeamId = await createTeam(request, "Another team");
  await signInPage(page, member);
  await makeTeamTokenThroughApi(page.request, teamId, "Report", member.password);
  await page.goto(`/settings/teams/${teamId}`);
  await expect(page.getByRole("link", { name: "See the groups" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See the API tokens" })).toHaveCount(0);

  await page.goto(`/settings/teams/${teamId}/tokens`);
  await expect(page.getByText("Your role in this team does not allow this.")).toBeVisible();
  await expect(tokenRows(page)).toHaveCount(0);
  await expect(page.getByTestId("team-api-tokens").getByRole("link")).toHaveText(teamName);

  await page.goto(`/settings/teams/${otherTeamId}/tokens`);
  await expect(page.getByText("You are in no team with this address.")).toBeVisible();
});

test("AP-01.8 a team without tokens says so", async ({ page, request }) => {
  const teamId = await makeTeamOfThree(page, request);
  await page.goto(`/settings/teams/${teamId}/tokens`);
  await expect(page.getByText("Nobody has a token for this team.")).toBeVisible();
});
