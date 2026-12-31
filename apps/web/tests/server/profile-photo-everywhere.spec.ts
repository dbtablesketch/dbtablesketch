// A person's photo wherever their name has an avatar (AC-07.6), with three people against the real
// binary: the admin, a member of the team and a guest of one diagram.
import { openManageAccess } from "../e2e/manage-access-pages";
import { accessEntry } from "../e2e/manage-access-people-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { userRow } from "../e2e/users-pages";
import { admin, member, signInPage } from "./account-steps";
import {
  answerThroughApi,
  expectNoAxeViolationsInPanel,
  messageShown,
  openDiscussion,
  openDiscussionsTab,
  startDiscussionThroughApi,
} from "./discussion-steps";
import {
  avatarNamed,
  avatars,
  openForGuest,
  openForMemberAndAdmin,
  wideScreen,
} from "./presence-steps";
import {
  accountMenuAvatar,
  accountMenuButton,
  expectPhoto,
  removePhotoThroughApi,
  setPhotoThroughApi,
} from "./profile-photo-steps";
import {
  makeProposingToken,
  openProposal,
  openProposalsTab,
  proposalHead,
  proposalListTab,
  proposalRow,
  proposalsAddress,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";
import { cleo, makeTeamOfThree } from "./team-steps";

test.use({ viewport: wideScreen });

/** How soon the others in an open diagram see a new photo. */
const liveMilliseconds = 5_000;

test("AC-07.6 the others in a diagram see a photo that is set, changed and removed within 5 seconds, a guest's too", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  const memberFor = (viewer: typeof page) => avatarNamed(viewer, `${member.name}, editing`);
  const guestFor = (viewer: typeof page) => avatarNamed(viewer, `${cleo.name}, viewing`);
  await expect(avatars(adminPage)).toHaveText(["BM", "CE"]);
  await expect(avatars(adminPage).locator("img")).toHaveCount(0);

  for (const color of ["#be185d", "#1e3a8a"]) {
    const memberPhoto = await setPhotoThroughApi(page, page.request, color);
    for (const viewer of [adminPage, guestPage]) {
      await expect(memberFor(viewer).locator("img")).toHaveAttribute(
        "src",
        `/api/avatars/${memberPhoto}`,
        { timeout: liveMilliseconds },
      );
      await expectPhoto(memberFor(viewer), memberPhoto);
    }
  }
  const guestPhoto = await setPhotoThroughApi(guestPage, guestPage.request, "#166534");
  for (const viewer of [adminPage, page]) {
    await expect(guestFor(viewer).locator("img")).toHaveCount(1, { timeout: liveMilliseconds });
    await expectPhoto(guestFor(viewer), guestPhoto);
  }
  // Who has none keeps the initials beside the photos of the others.
  await expect(avatarNamed(page, `${admin.name}, editing`).locator("img")).toHaveCount(0);

  await removePhotoThroughApi(page.request);
  for (const viewer of [adminPage, guestPage]) {
    await expect(memberFor(viewer).locator("img")).toHaveCount(0, { timeout: liveMilliseconds });
  }
  await expect(avatars(adminPage)).toHaveText(["BM", "CE"]);
  await expectPhoto(guestFor(adminPage), guestPhoto);
  await adminPage.context().close();
  await guestPage.context().close();
});

test("AC-07.6 AC-07.8 discussions and Manage access have the photos, and axe finds nothing", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  const memberPhoto = await setPhotoThroughApi(page, page.request, "#be185d");
  const guestPhoto = await setPhotoThroughApi(guestPage, guestPage.request, "#166534");
  const threadId = await startDiscussionThroughApi(request, "Why two totals?");
  await answerThroughApi(page.request, threadId, "One is a copy.");
  await answerThroughApi(guestPage.request, threadId, "Which one?");

  for (const viewer of [adminPage, guestPage]) {
    await openDiscussionsTab(viewer);
    await openDiscussion(viewer, "Why two totals?");
    await expectPhoto(messageShown(viewer, "One is a copy."), memberPhoto);
    await expectPhoto(messageShown(viewer, "Which one?"), guestPhoto);
    const withoutPhoto = messageShown(viewer, "Why two totals?");
    await expect(withoutPhoto.locator("img")).toHaveCount(0);
    await expect(withoutPhoto).toContainText("AA");
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await guestPage.emulateMedia({ colorScheme });
    await expectNoAxeViolationsInPanel(guestPage, `the discussion with photos (${colorScheme})`);
  }

  await openManageAccess(adminPage);
  await expectPhoto(accessEntry(adminPage, member.name), memberPhoto);
  await expectPhoto(accessEntry(adminPage, cleo.name), guestPhoto);
  await expectNoAxeViolationsInBothThemes(adminPage, "Manage access with photos");
  await adminPage.context().close();
  await guestPage.context().close();
});

test("AC-07.6 AC-07.8 a proposal has the photo of who closed it, and none for the program that sent it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage } = await openForMemberAndAdmin(people);
  const guestPage = await openForGuest(people);
  const memberPhoto = await setPhotoThroughApi(page, page.request, "#be185d");
  await setPhotoThroughApi(adminPage, adminPage.request, "#166534");
  const token = await makeProposingToken(request);
  const titles = { member: "Add the day of birth", admin: "Add it once more" };
  const decline = async (decider: typeof request, title: string) => {
    const proposalId = await sendProposal(server.origin, token, title);
    const declined = await decider.post(`${proposalsAddress}/${proposalId}/decline`, {
      data: { reason: null },
    });
    expect(declined.status()).toBe(200);
  };
  await decline(page.request, titles.member);
  await decline(request, titles.admin);

  for (const viewer of [adminPage, guestPage]) {
    await openProposalsTab(viewer);
    await proposalListTab(viewer, "Closed").click();
    await expect(proposalRow(viewer, titles.member)).toContainText(admin.name);
    await expect(proposalRow(viewer, titles.member).locator("img")).toHaveCount(0);
    await openProposal(viewer, titles.member);
    const closer = proposalHead(viewer).locator("[data-proposal-closer]");
    await expect(closer).toContainText(member.name);
    await expectPhoto(closer, memberPhoto);
    await expect(proposalHead(viewer).locator("img")).toHaveCount(1);
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await guestPage.emulateMedia({ colorScheme });
    await expectNoAxeViolationsInPanel(guestPage, `the proposal with a photo (${colorScheme})`);
  }
  // Who has none keeps the initials.
  await removePhotoThroughApi(request);
  await adminPage.reload();
  await openProposalsTab(adminPage);
  await proposalListTab(adminPage, "Closed").click();
  await openProposal(adminPage, titles.admin);
  const closerWithoutPhoto = proposalHead(adminPage).locator("[data-proposal-closer]");
  await expect(closerWithoutPhoto).toContainText("AA");
  await expect(closerWithoutPhoto.locator("img")).toHaveCount(0);
  await adminPage.context().close();
  await guestPage.context().close();
});

test("AC-07.6 AC-07.8 a team's members and the Users page have the photos, and one that cannot be loaded leaves the initials", async ({
  page,
  request,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const cleoPhoto = await setPhotoThroughApi(page, page.request, "#5b21b6");
  await signInPage(page, admin);
  const adminPhoto = await setPhotoThroughApi(page, page.request, "#166534");
  const members = page.getByRole("region", { name: "Members" }).getByRole("listitem");
  const openTeam = async () => {
    await page.goto(`/settings/teams/${teamId}`);
    await expect(members).toHaveCount(3);
  };

  await openTeam();
  await expectPhoto(members.filter({ hasText: cleo.name }), cleoPhoto);
  await expectPhoto(members.filter({ hasText: admin.name }), adminPhoto);
  await expect(members.filter({ hasText: member.name }).locator("img")).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(page, "a team with photos");

  await page.goto("/settings/users");
  await expectPhoto(userRow(page, cleo.name), cleoPhoto);
  await expectPhoto(userRow(page, admin.name), adminPhoto);
  await expect(userRow(page, member.name).locator("img")).toHaveCount(0);
  await expect(userRow(page, member.name)).toContainText("BM");
  await expectNoAxeViolationsInBothThemes(page, "the Users page with photos");

  // The browser keeps a photo for a year, so new ones are asked for.
  await setPhotoThroughApi(page, page.request, "#ea580c");
  await page.route("**/api/avatars/*", (route) => route.abort());
  await openTeam();
  await expect(accountMenuAvatar(page)).toHaveText("AA");
  await expect(accountMenuButton(page).locator("img")).toHaveCount(0);
  const adminRow = members.filter({ hasText: admin.name });
  await expect(adminRow.locator("img")).toHaveCount(0);
  await expect(adminRow).toContainText("AA");
});
