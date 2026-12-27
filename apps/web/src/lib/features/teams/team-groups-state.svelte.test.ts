// The page of a team's groups on fake requests (TM-05.6): what each role may do, what is sent, and what
// a refusal leads to.
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { ListedUserGroup, TeamMember, TeamRole } from "#lib/server-api/teams-client.ts";

import { TeamGroupsState, type TeamGroupsPorts } from "./team-groups-state.svelte.ts";

const person = (userId: string, role: TeamRole): TeamMember => ({
  userId,
  name: userId,
  email: `${userId}@example.com`,
  role,
});

const backend: ListedUserGroup = {
  id: "backend",
  name: "Backend",
  isEveryone: false,
  memberUserIds: ["bea"],
  defaultLevel: "edit",
  diagramCount: 3,
};

const refusing = (code: string, status: number) => async (): Promise<never> => {
  throw new AuthRequestError({ code, status, message: `refused: ${code}` });
};

/** The page as somebody with the role sees it; `stored` is what the server has. */
async function openedWith(changes: Partial<TeamGroupsPorts> = {}) {
  const stored = {
    role: "admin" as TeamRole,
    members: [person("ada", "owner"), person("bea", "member"), person("cleo", "admin")],
    groups: [backend],
  };
  const ports = {
    readTeam: vi.fn(async () => ({ id: "shop", name: "Shop", role: stored.role })),
    listMembers: vi.fn(async () => stored.members),
    listGroups: vi.fn(async () => stored.groups),
    createGroup: vi.fn(async () => {}),
    changeGroup: vi.fn(async () => {}),
    deleteGroup: vi.fn(async () => {
      stored.groups = [];
    }),
    addMember: vi.fn(async () => {}),
    removeMember: vi.fn(async () => {}),
    onSignedOut: vi.fn(),
    ...changes,
  };
  const state = new TeamGroupsState(ports, {
    unexpectedAnswer: "Not understood.",
    created: (name) => `${name} made`,
    renamed: (name) => `${name} renamed`,
    membersSaved: (name) => `${name} saved`,
    deleted: (name) => `${name} deleted`,
  });
  await state.load();
  return { state, ports, stored };
}

test("TM-05.6 owners and admins run the groups, and a member only sees them", async () => {
  const { state, stored } = await openedWith();
  expect(state.canManage).toBe(true);
  expect(state.membersOf(backend).map(({ name }) => name)).toEqual(["bea"]);
  stored.role = "member";
  await state.load();
  expect(state.canManage).toBe(false);
  expect(state.view).toMatchObject({ kind: "ready", groups: [backend] });
});

test("TM-05.6 Delete counts the group's diagrams anew, asks, and then takes the group away", async () => {
  const { state, ports, stored } = await openedWith();
  stored.groups = [{ ...backend, diagramCount: 12 }];
  await state.openDeleteDialog(backend);
  expect(state.dialog).toMatchObject({ kind: "delete", isCounting: false });
  expect(state.dialog).toMatchObject({ group: { diagramCount: 12 } });
  expect(ports.deleteGroup).not.toHaveBeenCalled();
  await state.delete(backend);
  expect(ports.deleteGroup).toHaveBeenCalledWith("backend");
  expect(state.view).toMatchObject({ groups: [] });
  expect([state.isDialogOpen, state.notice]).toEqual([false, "Backend deleted"]);
});

test("TM-05.6 a count that cannot be read names no number", async () => {
  const { state, ports } = await openedWith();
  vi.mocked(ports.listGroups).mockImplementationOnce(refusing("internal", 500));
  await state.openDeleteDialog(backend);
  expect(state.dialog).toMatchObject({ isCounting: false, group: { diagramCount: null } });
});

test("TM-05.3 Save sends only who joined and who left, and nobody who left the team", async () => {
  const { state, ports } = await openedWith();
  state.openDialog({ kind: "members", group: backend });
  await state.saveMembers(backend, ["ada", "cleo", "gone"]);
  expect(vi.mocked(ports.addMember).mock.calls).toEqual([
    ["backend", "ada"],
    ["backend", "cleo"],
  ]);
  expect(vi.mocked(ports.removeMember).mock.calls).toEqual([["backend", "bea"]]);
  expect(state.isDialogOpen).toBe(false);
});

test("TM-05.3 a refused member keeps the dialog open with the reason, over the groups as they are", async () => {
  const { state, ports } = await openedWith({ addMember: vi.fn(refusing("not_in_team", 422)) });
  state.openDialog({ kind: "members", group: backend });
  await state.saveMembers(backend, ["bea", "cleo"]);
  expect([state.isDialogOpen, state.problem]).toEqual([true, "refused: not_in_team"]);
  expect(ports.listGroups).toHaveBeenCalledTimes(2);
});

test("TM-05.2 a taken name is said at the field", async () => {
  const { state } = await openedWith({ createGroup: vi.fn(refusing("group_name_taken", 409)) });
  state.openDialog({ kind: "new" });
  await state.create("backend", null);
  expect(state.isDialogOpen).toBe(true);
  expect([state.nameError, state.problem]).toEqual(["refused: group_name_taken", null]);
});

test("TM-05.4 none is sent as a level of its own", async () => {
  const { state, ports } = await openedWith();
  await state.chooseDefaultLevel(backend, null, "Changed");
  expect(ports.changeGroup).toHaveBeenCalledWith("backend", { defaultLevel: null });
  expect(state.notice).toBe("Changed");
});

test("TM-05.6 a refusal closes the dialog, says why and reads again", async () => {
  const { state, stored } = await openedWith({ deleteGroup: vi.fn(refusing("forbidden", 403)) });
  state.openDialog({ kind: "delete", group: backend, isCounting: false });
  stored.role = "member";
  await state.delete(backend);
  expect([state.isDialogOpen, state.problem]).toEqual([false, "refused: forbidden"]);
  expect(state.canManage).toBe(false);
});

test("TM-05.6 a team one is not in, a failure and an ended session", async () => {
  const outside = await openedWith({ readTeam: vi.fn(refusing("not_found", 404)) });
  expect(outside.state.view.kind).toBe("not-found");
  const failed = await openedWith({ listGroups: vi.fn(refusing("internal", 500)) });
  expect(failed.state.view).toEqual({ kind: "failed", reason: "refused: internal" });
  const signedOut = await openedWith({ listMembers: vi.fn(refusing("unauthenticated", 401)) });
  expect(signedOut.ports.onSignedOut).toHaveBeenCalled();
});
