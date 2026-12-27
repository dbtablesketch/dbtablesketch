// The page of a team's groups (/settings/teams/<team id>/groups, TM-05.6) of the server build against the
// real binary. The page is signed in as the team's admin unless a test says otherwise. The rules
// themselves have their Rust tests.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  chooseDefaultLevel,
  deleteGroupButton,
  expectNoSidewaysScrolling,
  groupMembers,
  groupRow,
  groupsNotice,
  levelButton,
  makeGroupByKeyboard,
  newGroupButton,
  toggleMembersByKeyboard,
} from "../e2e/team-groups-pages";
import { admin, member, signInPage } from "./account-steps";
import { onlineShopText } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { cleo, makeTeamOfThree, readPeople } from "./team-steps";

type StoredGroup = {
  id: string;
  name: string;
  default_level: string | null;
  member_user_ids: string[];
  diagram_count: number;
};

async function readGroup(
  request: APIRequestContext,
  teamId: string,
  name: string,
): Promise<StoredGroup | undefined> {
  const answer = await request.get(`/api/teams/${teamId}/groups`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as StoredGroup[]).find((group) => group.name === name);
}

async function openGroups(page: Page, teamId: string): Promise<void> {
  await page.goto(`/settings/teams/${teamId}/groups`);
  await expect(groupRow(page, "Everyone")).toBeVisible();
}

async function createGroup(
  request: APIRequestContext,
  teamId: string,
  name: string,
  defaultLevel: string | null,
): Promise<void> {
  const created = await request.post(`/api/teams/${teamId}/groups`, {
    data: { name, default_level: defaultLevel },
  });
  expect(created.status()).toBe(201);
}

async function createTeamDiagrams(
  request: APIRequestContext,
  teamId: string,
  diagramCount: number,
): Promise<void> {
  for (let diagramNumber = 1; diagramNumber <= diagramCount; diagramNumber += 1) {
    const document = JSON.parse(onlineShopText) as { id: string };
    document.id = `team-diagram-${diagramNumber}`;
    const created = await request.post(`/api/diagrams?team_id=${teamId}`, { data: document });
    expect(created.status()).toBe(201);
  }
}

test("TM-05.6 an admin makes a group, fills it and changes levels with the keyboard alone", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await page.goto(`/settings/teams/${teamId}`);
  await page.getByRole("link", { name: "See the groups" }).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/settings/teams/${teamId}/groups`);
  await expect(groupMembers(page, "Everyone")).toHaveText([admin.name, member.name, cleo.name]);
  await expect(deleteGroupButton(page, "Everyone")).toHaveCount(0);

  await makeGroupByKeyboard(page, "Backend");
  await toggleMembersByKeyboard(page, "Backend", [member.name, cleo.name]);
  await expect(groupMembers(page, "Backend")).toHaveText([member.name, cleo.name]);
  await toggleMembersByKeyboard(page, "Backend", [cleo.name]);
  await expect(groupMembers(page, "Backend")).toHaveText([member.name]);
  await chooseDefaultLevel(page, "Backend", "Can comment", "Can manage access");
  await chooseDefaultLevel(page, "Everyone", "Can edit", "None");

  const people = await readPeople(request, teamId);
  const memberId = people.find(({ email }) => email === member.email)?.user_id;
  expect(await readGroup(request, teamId, "Backend")).toMatchObject({
    default_level: "admin",
    member_user_ids: [memberId],
  });
  expect((await readGroup(request, teamId, "Everyone"))?.default_level).toBeNull();
  await page.getByRole("link", { name: teamName }).click();
  await expect(page).toHaveURL(`${server.origin}/settings/teams/${teamId}`);
});

test("TM-05.6 Delete says how many diagrams the group has access to, and asks first", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await createGroup(request, teamId, "Backend", "view");
  await openGroups(page, teamId);
  // Made after the page was read: the question counts them again.
  await createTeamDiagrams(request, teamId, 2);

  await deleteGroupButton(page, "Backend").click();
  const question = page.getByRole("dialog", { name: "Delete Backend?" });
  await expect(question).toContainText("2 diagrams are shared with this group.");
  await expectNoAxeViolationsInBothThemes(page, "the question before a group is deleted");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(deleteGroupButton(page, "Backend")).toBeFocused();
  expect((await readGroup(request, teamId, "Backend"))?.diagram_count).toBe(2);

  await deleteGroupButton(page, "Backend").click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(groupRow(page, "Backend")).toHaveCount(0);
  await expect(groupsNotice(page)).toHaveText("The group Backend was deleted.");
  await expect(page.getByRole("heading", { name: "Groups", level: 2 })).toBeFocused();
  expect(await readGroup(request, teamId, "Backend")).toBeUndefined();
});

test("TM-05.2 TM-05.6 a taken name is said at the field, and a group is renamed", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await createGroup(request, teamId, "Backend", null);
  await createGroup(request, teamId, "Design", null);
  await openGroups(page, teamId);
  await page.getByRole("button", { name: "Rename Design" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename Design" });
  await dialog.getByLabel("Group name").fill("backend");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-field-error="group-name"]')).toHaveText(
    "The team has a group with this name already.",
  );
  await expect(dialog.getByLabel("Group name")).toBeFocused();
  await dialog.getByLabel("Group name").fill("Drawing");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rename Drawing" })).toBeFocused();
  await expect(groupRow(page, "Design")).toHaveCount(0);
  expect(await readGroup(request, teamId, "Design")).toBeUndefined();
});

test("TM-05.6 a member sees the groups without the controls, also on a phone", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await createGroup(request, teamId, "Backend", "comment");
  await signInPage(page, member);
  await page.setViewportSize({ width: 360, height: 700 });
  await openGroups(page, teamId);
  await expect(groupRow(page, "Backend")).toContainText("Default level: Can comment");
  await expect(newGroupButton(page)).toHaveCount(0);
  await expect(page.getByTestId("team-groups").getByRole("button")).toHaveCount(0);
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "a member's page of the groups");
});

test("TM-05.6 an admin made a member meanwhile reads why, and nothing is changed", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await createGroup(request, teamId, "Backend", "view");
  await openGroups(page, teamId);
  await expect(levelButton(page, "Backend", "Can view")).toBeVisible();
  const people = await readPeople(request, teamId);
  const cleoId = people.find(({ email }) => email === cleo.email)?.user_id;
  const lowered = await request.patch(`/api/teams/${teamId}/members/${cleoId}`, {
    data: { role: "member" },
  });
  expect(lowered.status()).toBe(200);

  await levelButton(page, "Backend", "Can view").click();
  await page.getByRole("menuitemradio", { name: "Can edit" }).click();
  await expect(page.getByRole("alert")).toHaveText("Your role in this team does not allow this.");
  await expect(newGroupButton(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Groups", level: 2 })).toBeFocused();
  expect((await readGroup(request, teamId, "Backend"))?.default_level).toBe("view");
});
