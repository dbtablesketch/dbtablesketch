// The team pages (/settings/teams, TM-02.6) of the server build against the real binary. Each test
// starts its own fresh server (server-fixture.ts); `request` holds the owner's cookie, and the page
// signs in as the person who looks.
import type { Locator, Page } from "@playwright/test";

import { readClipboardText } from "../e2e/clipboard-steps";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { admin, member, setUpThroughApi, signInPage } from "./account-steps";
import { skipWithoutDesignPreview } from "./design-preview-steps";
import { onlineShopText } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { cleo, makeTeamOfThree, peopleByRole, readPeople } from "./team-steps";

const membersSection = (page: Page) => page.getByRole("region", { name: "Members" });
const invitationsSection = (page: Page) =>
  page.getByRole("region", { name: "Pending invitations" });
const inviteButton = (page: Page) => page.getByRole("button", { name: "Invite", exact: true });
const leaveButton = (page: Page) => page.getByRole("button", { name: "Leave team" });
const deleteButton = (page: Page) => page.getByRole("button", { name: "Delete team" });
const roleButton = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^Role of ${name}: `) });
const removeButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Remove ${name}` });

async function openTeam(page: Page, teamId: string): Promise<void> {
  await page.goto(`/settings/teams/${teamId}`);
  await expect(page.getByRole("heading", { name: teamName, level: 2 })).toBeVisible();
}

/** Moves down an open menu with the arrow key until the item has the focus, then takes it. */
async function takeMenuItemByKeyboard(page: Page, menuItem: Locator): Promise<void> {
  await expect(menuItem).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(menuItem).toBeFocused({ timeout: 250 });
  }).toPass();
  await page.keyboard.press("Enter");
}

type PageOfRole = {
  hasManagement: boolean;
  /** Whose role can be changed, and who can be removed, by name. */
  changeable: string[];
  removable: string[];
  hasDelete: boolean;
};

const pageOfRole: Record<keyof typeof peopleByRole, PageOfRole> = {
  member: { hasManagement: false, changeable: [], removable: [], hasDelete: false },
  admin: {
    hasManagement: true,
    changeable: [member.name, cleo.name],
    removable: [member.name],
    hasDelete: false,
  },
  owner: {
    hasManagement: true,
    changeable: [member.name, cleo.name],
    removable: [member.name, cleo.name],
    hasDelete: true,
  },
};

for (const role of ["member", "admin", "owner"] as const) {
  test(`TM-02.6 the ${role} sees the people and only what the role may do, also on a phone`, async ({
    page,
    request,
  }) => {
    const teamId = await makeTeamOfThree(page, request);
    await signInPage(page, peopleByRole[role]);
    await openTeam(page, teamId);
    const expected = pageOfRole[role];

    for (const person of Object.values(peopleByRole)) {
      const row = membersSection(page).getByRole("listitem").filter({ hasText: person.email });
      await expect(row).toContainText(person.name);
      await expect(roleButton(page, person.name)).toHaveCount(
        expected.changeable.includes(person.name) ? 1 : 0,
      );
      await expect(removeButton(page, person.name)).toHaveCount(
        expected.removable.includes(person.name) ? 1 : 0,
      );
    }
    await expect(leaveButton(page)).toBeVisible();
    await expect(inviteButton(page)).toHaveCount(expected.hasManagement ? 1 : 0);
    await expect(invitationsSection(page)).toHaveCount(expected.hasManagement ? 1 : 0);
    await expect(page.getByLabel("Team name")).toHaveCount(expected.hasManagement ? 1 : 0);
    await expect(deleteButton(page)).toHaveCount(expected.hasDelete ? 1 : 0);
    if (expected.hasManagement) {
      await roleButton(page, member.name).click();
      await expect(page.getByRole("menuitemradio")).toHaveText(
        role === "owner" ? ["Member", "Admin", "Owner"] : ["Member", "Admin"],
      );
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitemradio")).toHaveCount(0);
    }

    await page.setViewportSize({ width: 360, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectNoAxeViolationsInBothThemes(page, `the team page of the ${role}`);
  });
}

test("TM-02.6 TM-01.2 an admin invites by keyboard, copies the link shown once and revokes it", async ({
  page,
  request,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const teamId = await makeTeamOfThree(page, request);
  await openTeam(page, teamId);

  await inviteButton(page).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await page.keyboard.type("dan@example.com");
  await page.keyboard.press("Enter");

  const linkInput = dialog.getByLabel("Link", { exact: true });
  await expect(linkInput).toHaveValue(/\/invite#.+/);
  await expect(dialog).toContainText("It is shown only now");
  const link = await linkInput.inputValue();
  // Neither Escape nor a click beside the dialog loses the link.
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  await expect(linkInput).toHaveValue(link);
  await dialog.getByRole("button", { name: "Copy link" }).press("Enter");
  await expect(dialog.getByText("Link copied.")).toBeVisible();
  expect(await readClipboardText(page)).toBe(link);
  await expectNoAxeViolationsInBothThemes(page, "the dialog with the link");
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(inviteButton(page)).toBeFocused();

  const invitation = invitationsSection(page).getByRole("listitem");
  await expect(invitation).toContainText("dan@example.com");
  await expect(invitation).toContainText(`Member, invited by ${cleo.name}`);
  await invitation.getByRole("button", { name: "Revoke" }).press("Enter");
  await expect(invitation).toHaveCount(0);
  await expect(page.getByRole("heading", { name: teamName, level: 2 })).toBeFocused();
  const pending = await request.get(`/api/teams/${teamId}/invitations`);
  expect(await pending.json()).toEqual([]);
});

test("TM-02.6 the owner changes a role and removes a member by keyboard", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await signInPage(page, admin);
  await openTeam(page, teamId);

  await roleButton(page, member.name).press("Enter");
  await takeMenuItemByKeyboard(page, page.getByRole("menuitemradio", { name: "Admin" }));
  await expect(page.getByTestId("team-notice")).toHaveText(
    `${member.name} has the role Admin now.`,
  );
  await expect(roleButton(page, member.name)).toHaveText("Admin");
  expect((await readPeople(request, teamId)).map(({ role }) => role)).toEqual([
    "owner",
    "admin",
    "admin",
  ]);

  await removeButton(page, member.name).press("Enter");
  const dialog = page.getByRole("dialog", { name: `Remove ${member.name}?` });
  await dialog.getByRole("button", { name: "Remove", exact: true }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("team-notice")).toHaveText(
    `${member.name} is no longer in the team.`,
  );
  await expect(membersSection(page).getByRole("listitem")).toHaveCount(2);
  expect((await readPeople(request, teamId)).map(({ name }) => name)).toEqual([
    admin.name,
    cleo.name,
  ]);
});

test("TM-02.4 TM-02.6 the last owner reads what to do before leaving, and leaves after it", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await signInPage(page, admin);
  await openTeam(page, teamId);

  await leaveButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Make another member an owner first, or delete the team.");
  await expect(dialog.getByRole("button", { name: "Leave team" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await expect(dialog).toHaveCount(0);

  await roleButton(page, cleo.name).click();
  await page.getByRole("menuitemradio", { name: "Owner" }).click();
  await expect(roleButton(page, cleo.name)).toHaveText("Owner");
  await leaveButton(page).click();
  await dialog.getByRole("button", { name: "Leave team" }).click();
  await expect(page).toHaveURL(`${server.origin}/settings/teams`);
  await expect(page.getByText("You are in no team yet.")).toBeVisible();
  expect((await request.get(`/api/teams/${teamId}`)).status()).toBe(404);
});

test("TM-01.8 the owner deletes the team after typing its name, and reads how many diagrams go", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  for (const diagramNumber of [1, 2]) {
    const document = JSON.parse(onlineShopText) as { id: string };
    document.id = `team-diagram-${diagramNumber}`;
    const created = await request.post(`/api/diagrams?team_id=${teamId}`, { data: document });
    expect(created.status()).toBe(201);
  }
  // A diagram in a folder counts like any other, and the folder goes with the team.
  const madeFolder = await request.post(`/api/teams/${teamId}/folders`, {
    data: { name: "Drafts" },
  });
  expect(madeFolder.status()).toBe(201);
  const put = await request.put("/api/diagrams/team-diagram-1/folder", {
    data: { folder_id: ((await madeFolder.json()) as { id: string }).id },
  });
  expect(put.status()).toBe(204);
  await signInPage(page, admin);
  await openTeam(page, teamId);

  await deleteButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    "This deletes the team and its 2 diagrams. This cannot be undone.",
  );
  await expectNoAxeViolationsInBothThemes(page, "the dialog of deleting a team");
  const confirmButton = dialog.getByRole("button", { name: "Delete team" });
  await dialog.getByLabel("Type the team's name to confirm").fill(teamName.toLowerCase());
  await expect(confirmButton).toBeDisabled();
  await dialog.getByLabel("Type the team's name to confirm").fill(teamName);
  await confirmButton.click();

  await expect(page).toHaveURL(`${server.origin}/settings/teams`);
  await expect(page.getByText(`${teamName} was deleted.`)).toBeVisible();
  expect((await request.get(`/api/teams/${teamId}`)).status()).toBe(404);
  expect((await request.get("/api/diagrams/team-diagram-1")).status()).toBe(404);
});

test("TM-02.6 an admin made a member meanwhile reads why, sees less, and nothing is changed", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  await openTeam(page, teamId);
  await expect(removeButton(page, member.name)).toBeVisible();
  const people = await readPeople(request, teamId);
  const cleoId = people.find(({ email }) => email === cleo.email)?.user_id;
  const lowered = await request.patch(`/api/teams/${teamId}/members/${cleoId}`, {
    data: { role: "member" },
  });
  expect(lowered.status()).toBe(200);

  await removeButton(page, member.name).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Your role in this team does not allow this.");
  await expect(dialog).toHaveCount(0);
  await expect(inviteButton(page)).toHaveCount(0);
  await expect(removeButton(page, member.name)).toHaveCount(0);
  expect((await readPeople(request, teamId)).map(({ email }) => email)).toContain(member.email);
});

test("TM-01.1 TM-02.6 a first team is made from the list, renamed, and found there again", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/account");
  await page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("link", { name: "Teams" })
    .click();
  await expect(page).toHaveURL(`${server.origin}/settings/teams`);
  await expect(page.getByText("You are in no team yet.")).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the list without a team");

  await page.getByRole("button", { name: "New team" }).press("Enter");
  const nameInput = page.getByRole("dialog").getByLabel("Team name");
  await expect(nameInput).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-field-error="new-team-name"]')).toBeVisible();
  await page.keyboard.type("Shop");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings\/teams\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Shop", level: 2 })).toBeVisible();

  await page.getByLabel("Team name").fill("Store");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Store", level: 2 })).toBeVisible();
  await page.getByRole("link", { name: "All teams" }).click();
  const team = page.getByRole("region", { name: "Teams" }).getByRole("listitem");
  await expect(team).toContainText("Owner");
  await team.getByRole("link", { name: "Store" }).click();
  await expect(page.getByRole("heading", { name: "Store", level: 2 })).toBeVisible();
});

test("TM-02.1 the page of a team one is not in is the page of no team", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  expect((await page.request.delete(`/api/teams/${teamId}/members/me`)).status()).toBe(204);
  const shownTexts: string[] = [];
  for (const address of [teamId, "no-such-team"]) {
    await page.goto(`/settings/teams/${address}`);
    await expect(page.getByText("You are in no team with this address.")).toBeVisible();
    shownTexts.push(await page.getByRole("main").innerText());
  }
  expect(shownTexts[0]).toBe(shownTexts[1]);
});

for (const role of ["member", "admin", "owner"] as const) {
  test(`TM-02.6 the ${role}'s page looks as in the design preview`, async ({ page, request }) => {
    skipWithoutDesignPreview();
    const teamId = await makeTeamOfThree(page, request);
    const invited = await request.post(`/api/teams/${teamId}/invitations`, {
      data: { email: "dan@example.com", role: "member" },
    });
    expect(invited.status()).toBe(201);
    await signInPage(page, peopleByRole[role]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const images: Buffer[] = [];
      for (const address of [`/settings/teams/${teamId}`, `/design-preview/teams/${role}`]) {
        await page.goto(address);
        await expect(leaveButton(page)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        // Only the preview's people have photos (AC-07.6), which profile-photo-everywhere.spec.ts looks
        // at, so both are compared with the initials below them.
        images.push(
          await page
            .getByTestId("team-settings")
            .screenshot({ animations: "disabled", style: "img { visibility: hidden; }" }),
        );
      }
      expect(
        images[0]?.equals(images[1] ?? Buffer.alloc(0)),
        `the same pixels in ${colorScheme}`,
      ).toBe(true);
    }
  });
}
