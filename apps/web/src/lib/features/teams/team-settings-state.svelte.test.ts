// One team's page on fake requests (TM-02.6): what each role may do, and what a refusal leads to.
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type {
  MadeInvitation,
  PendingInvitation,
  Team,
  TeamMember,
  TeamRole,
} from "#lib/server-api/teams-client.ts";

import { TeamSettingsState, type TeamSettingsPorts } from "./team-settings-state.svelte.ts";

const person = (userId: string, role: TeamRole): TeamMember => ({
  userId,
  name: userId,
  email: `${userId}@example.com`,
  role,
});
const ada = person("ada", "owner");
const bea = person("bea", "member");
const cleo = person("cleo", "admin");
const invitation: PendingInvitation = {
  id: "invitation",
  email: "dan@example.com",
  role: "member",
  inviterName: "ada",
  expiresAt: "2027-01-03T10:00:00Z",
  emailStatus: "queued",
};
const madeInvitation: MadeInvitation = {
  email: "eve@example.com",
  role: "member",
  expiresAt: "2027-01-03T10:00:00Z",
  link: "https://example.com/invite#token",
  emailStatus: "queued",
};

const refusal = (code: string, status: number) =>
  new AuthRequestError({ code, status, message: `refused: ${code}` });

const refusing = (code: string, status: number) => async (): Promise<never> => {
  throw refusal(code, status);
};

/** The page of a team as `viewer` sees it; `stored` is what the server has. */
async function openedBy(
  viewer: TeamMember,
  changes: Partial<TeamSettingsPorts> = {},
  members: TeamMember[] = [ada, bea, cleo],
) {
  const stored = { members, invitations: [invitation] };
  const roleOfViewer = () =>
    stored.members.find(({ userId }) => userId === viewer.userId)?.role ?? "member";
  const ports = {
    readTeam: vi.fn(async (): Promise<Team> => ({
      id: "shop",
      name: "Shop",
      role: roleOfViewer(),
    })),
    listMembers: vi.fn(async () => stored.members),
    listInvitations: vi.fn(async () => stored.invitations),
    renameTeam: vi.fn(async (name: string): Promise<Team> => ({
      id: "shop",
      name,
      role: roleOfViewer(),
    })),
    changeRole: vi.fn(async (userId: string, role: TeamRole) => {
      stored.members = stored.members.map((member) =>
        member.userId === userId ? { ...member, role } : member,
      );
      return person(userId, role);
    }),
    removeMember: vi.fn(async (userId: string) => {
      stored.members = stored.members.filter((member) => member.userId !== userId);
    }),
    leaveTeam: vi.fn(async () => {}),
    readIsEmailOn: vi.fn(async () => true),
    invite: vi.fn(async () => madeInvitation),
    sendInvitationAgain: vi.fn(async () => madeInvitation),
    revokeInvitation: vi.fn(async () => {}),
    countDiagrams: vi.fn(async () => 12),
    deleteTeam: vi.fn(async () => {}),
    onLeft: vi.fn(),
    onDeleted: vi.fn(),
    onSignedOut: vi.fn(),
    ...changes,
  };
  const state = new TeamSettingsState(viewer.userId, ports, {
    unexpectedAnswer: "Not understood.",
    renamed: "Renamed.",
    roleNames: { member: "Member", admin: "Admin", owner: "Owner" },
    roleChanged: (name, roleName) => `${name}: ${roleName}`,
    removed: (name) => `${name} removed`,
    revoked: (email) => `${email} revoked`,
  });
  await state.load();
  return { state, ports, stored };
}

const shownMembers = (state: TeamSettingsState) =>
  state.view.kind === "ready" ? state.view.members : [];

test("TM-02.6 each role may do what its row of the table says", async () => {
  const memberPage = await openedBy(bea);
  expect(memberPage.ports.listInvitations).not.toHaveBeenCalled();
  expect([memberPage.state.canManage, memberPage.state.isOwner]).toEqual([false, false]);

  const adminPage = await openedBy(cleo);
  expect([adminPage.state.canManage, adminPage.state.isOwner]).toEqual([true, false]);

  const ownerPage = await openedBy(ada);
  expect([ownerPage.state.canManage, ownerPage.state.isOwner]).toEqual([true, true]);

  const rights = ({ state }: { state: TeamSettingsState }) =>
    [ada, bea, cleo].map((member) => [state.rolesFor(member).join(" "), state.canRemove(member)]);
  expect(rights(memberPage)).toEqual([
    ["", false],
    ["", false],
    ["", false],
  ]);
  // Nobody removes themselves: that is leaving.
  expect(rights(adminPage)).toEqual([
    ["", false],
    ["member admin", true],
    ["member admin", false],
  ]);
  // The only owner stays one.
  expect(rights(ownerPage)).toEqual([
    ["", false],
    ["member admin owner", true],
    ["member admin owner", true],
  ]);
});

test("TM-02.4 the only owner is told what to do, and with a second owner may leave", async () => {
  const { state, ports } = await openedBy(ada);
  state.openLeaveDialog();
  expect(state.dialog).toEqual({ kind: "only-owner" });
  state.closeDialog();
  await state.chooseRole(cleo, "owner");
  expect(state.notice).toBe("cleo: Owner");
  state.openLeaveDialog();
  expect(state.dialog).toEqual({ kind: "leave" });
  await state.leave();
  expect(state.isDialogOpen).toBe(false);
  expect(ports.onLeft).toHaveBeenCalledWith({ id: "shop", name: "Shop", role: "owner" });
});

test("TM-02.6 lowering one's own role asks first, and the page then shows less", async () => {
  const { state, ports } = await openedBy(cleo);
  await state.chooseRole(cleo, "member");
  expect(state.dialog).toEqual({ kind: "lower-own-role", member: cleo, role: "member" });
  expect(ports.changeRole).not.toHaveBeenCalled();
  await state.changeRole(cleo, "member");
  expect(state.isDialogOpen).toBe(false);
  expect(state.canManage).toBe(false);
  expect(state.view).toMatchObject({ kind: "ready", invitations: [] });
});

test("TM-01.2 the link of an invitation stays there also when the list cannot be read again", async () => {
  let isBroken = false;
  const { state } = await openedBy(cleo, {
    listInvitations: async () => {
      if (isBroken) {
        throw refusal("unreachable", 0);
      }
      return [invitation];
    },
  });
  state.openDialog({ kind: "invite" });
  isBroken = true;
  await state.invite("eve@example.com", "member");
  expect(state.isDialogOpen).toBe(true);
  expect(state.dialog).toEqual({ kind: "invitation-link", invitation: madeInvitation });
  expect(state.problem).toBeNull();
  expect(shownMembers(state)).toHaveLength(3);
});

test("TM-02.6 a refusal since the role is lower now is said on the page, which is read again", async () => {
  const { state, stored } = await openedBy(cleo, { removeMember: refusing("forbidden", 403) });
  state.openDialog({ kind: "remove", member: bea });
  stored.members = [ada, bea, person("cleo", "member")];
  await state.remove(bea);
  expect(state.isDialogOpen).toBe(false);
  expect(state.problem).toBe("refused: forbidden");
  expect(state.canManage).toBe(false);
  expect(shownMembers(state)).toHaveLength(3);
});

test("TM-02.1 a team the person is no longer in shows as not found", async () => {
  let isGone = false;
  const { state } = await openedBy(cleo, {
    readTeam: async () => {
      if (isGone) {
        throw refusal("not_found", 404);
      }
      return { id: "shop", name: "Shop", role: "admin" };
    },
    revokeInvitation: refusing("not_found", 404),
  });
  isGone = true;
  await state.revoke(invitation);
  expect(state.view).toEqual({ kind: "not-found" });
});

test("TM-02.6 a refused field is said at the field, and a failed request in the open dialog", async () => {
  const failures = [
    new AuthRequestError({
      code: "invalid_fields",
      message: "Some fields are not valid.",
      status: 422,
      fields: { email: { code: "email_invalid", message: "Enter an email." } },
    }),
    refusal("unreachable", 0),
  ];
  const { state } = await openedBy(cleo, {
    invite: async () => {
      throw failures.shift();
    },
  });
  state.openDialog({ kind: "invite" });
  await state.invite("nobody", "member");
  expect([state.fieldErrors, state.problem]).toEqual([{ email: "Enter an email." }, null]);
  await state.invite("eve@example.com", "member");
  expect([state.fieldErrors, state.problem]).toEqual([{}, "refused: unreachable"]);
  expect(state.isDialogOpen).toBe(true);
});

test("TM-01.8 deleting counts the diagrams first, and goes without a count when that fails", async () => {
  const { state, ports } = await openedBy(ada);
  const counting = state.openDeleteDialog();
  expect(state.dialog).toEqual({ kind: "delete", diagramCount: null, isCounting: true });
  await counting;
  expect(state.dialog).toEqual({ kind: "delete", diagramCount: 12, isCounting: false });
  await state.deleteTeam("Shop");
  expect(ports.deleteTeam).toHaveBeenCalledWith("Shop");
  expect(ports.onDeleted).toHaveBeenCalledOnce();

  const uncounted = await openedBy(ada, { countDiagrams: refusing("unreachable", 0) });
  await uncounted.state.openDeleteDialog();
  expect(uncounted.state.dialog).toEqual({ kind: "delete", diagramCount: null, isCounting: false });
});

test("TM-02.6 a session that ended leads to signing in", async () => {
  const { state, ports } = await openedBy(ada, {
    renameTeam: refusing("unauthenticated", 401),
  });
  await state.rename("Store");
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
});

test("TM-09.4 sending again answers the new link, and a refusal reads the team again", async () => {
  const sendInvitationAgain = vi.fn(async () => madeInvitation);
  const { state, stored, ports } = await openedBy(cleo, { sendInvitationAgain });
  expect(state.isEmailOn).toBe(true);
  expect(await state.sendAgain(invitation)).toEqual({ kind: "made", invitation: madeInvitation });
  expect(sendInvitationAgain).toHaveBeenCalledWith("invitation");

  sendInvitationAgain.mockRejectedValueOnce(refusal("invitation_not_found", 404));
  stored.invitations = [];
  expect(await state.sendAgain(invitation)).toEqual({
    kind: "refused",
    problem: "refused: invitation_not_found",
  });
  expect(state.view).toMatchObject({ kind: "ready", invitations: [] });
  expect([state.problem, state.isBusy]).toEqual([null, false]);

  sendInvitationAgain.mockRejectedValueOnce(refusal("not_signed_in", 401));
  expect(await state.sendAgain(invitation)).toBeNull();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
});

test("TM-09.4 the status is read again, but not over a newer change and not with email off", async () => {
  const sentInvitation: PendingInvitation = { ...invitation, emailStatus: "sent" };
  const { state, stored } = await openedBy(cleo);
  stored.invitations = [sentInvitation];
  await state.readMailStatusAgain();
  expect(state.view).toMatchObject({ invitations: [sentInvitation] });

  const reading = state.readMailStatusAgain();
  await state.revoke(sentInvitation);
  await reading;
  expect(state.view).toMatchObject({ invitations: [] });

  const listInvitations = vi.fn(async () => [invitation]);
  const withoutEmail = await openedBy(cleo, { listInvitations, readIsEmailOn: async () => false });
  await withoutEmail.state.readMailStatusAgain();
  expect(listInvitations).toHaveBeenCalledOnce();
});

test("TM-10.4 whom the provider put into the team can only be made an owner, and only by one", async () => {
  const fromProvider: TeamMember = { ...cleo, isFromProvider: true };
  const members = [ada, bea, fromProvider];
  const { state } = await openedBy(ada, {}, members);
  // Without a claim named nobody decides about them, so they are like the others.
  expect(state.rolesFor(fromProvider)).toEqual(["member", "admin", "owner"]);
  expect(state.canRemove(fromProvider)).toBe(true);

  state.isProviderInCharge = true;
  expect(state.rolesFor(fromProvider)).toEqual(["admin", "owner"]);
  expect(state.canRemove(fromProvider)).toBe(false);
  expect(state.rolesFor(bea)).toEqual(["member", "admin", "owner"]);
  expect(state.canRemove(bea)).toBe(true);

  const adminPage = await openedBy(fromProvider, {}, [...members, { ...bea, userId: "dan" }]);
  adminPage.state.isProviderInCharge = true;
  // Their own role too: they can leave the team instead.
  expect(adminPage.state.rolesFor(fromProvider)).toEqual([]);
  expect(adminPage.state.canRemove(bea)).toBe(true);
});

test("TM-10.4 a member from the provider who is made an owner is one by hand", async () => {
  const fromProvider: TeamMember = { ...bea, isFromProvider: true };
  const { state } = await openedBy(ada, {}, [ada, fromProvider]);
  state.isProviderInCharge = true;
  await state.chooseRole(fromProvider, "owner");
  const madeOwner = shownMembers(state).find(({ userId }) => userId === "bea");
  expect(madeOwner).toEqual({ ...bea, role: "owner" });
  expect(state.canRemove(madeOwner as TeamMember)).toBe(true);
});
