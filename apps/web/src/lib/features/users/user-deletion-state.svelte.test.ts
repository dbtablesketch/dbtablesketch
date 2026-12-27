// Deleting somebody's account on fake requests (SV-10.5).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { DeletionOutlook, ListedUser, OwnerlessTeam } from "#lib/server-api/users-client.ts";

import { UserDeletionState, type UserDeletionPorts } from "./user-deletion-state.svelte.ts";

const bea: ListedUser = {
  id: "bea",
  name: "Bea",
  email: "Bea@example.com",
  role: "member",
  isSuspended: false,
  createdAt: "2026-12-13T09:30:00Z",
  lastSignInAt: null,
};

const teamOf = (id: string, ...memberIds: string[]): OwnerlessTeam => ({
  id,
  name: id,
  members: memberIds.map((memberId) => ({ id: memberId, name: memberId })),
});
const outlookOf = (...ownerlessTeams: OwnerlessTeam[]): DeletionOutlook => ({
  personalDiagramCount: 3,
  deletedTeamCount: 0,
  ownerlessTeams,
});

const refusal = (code: string, status: number) =>
  new AuthRequestError({ code, status, message: `refused: ${code}` });

function stateWith(changes: Partial<UserDeletionPorts> = {}) {
  const ports = {
    readDeletionOutlook: vi.fn(async () => outlookOf()),
    deleteUser: vi.fn(async () => {}),
    onUserGone: vi.fn(async () => {}),
    onSignedOut: vi.fn(),
    onAdminLost: vi.fn(),
    ...changes,
  };
  return { ports, state: new UserDeletionState(ports, "Not understood.") };
}

test("SV-10.5 Delete waits for the email and an owner for every team, and sends both", async () => {
  const { ports, state } = stateWith({
    readDeletionOutlook: async () => outlookOf(teamOf("shop", "cleo"), teamOf("depot", "ada")),
  });
  await state.open(bea);
  expect(state.canDelete).toBe(false);
  state.confirmation = " bea@example.com ";
  expect(state.canDelete).toBe(false);
  state.chooseOwner("shop", "cleo");
  expect(state.canDelete).toBe(false);
  await state.deleteUser();
  expect(ports.deleteUser).not.toHaveBeenCalled();
  state.chooseOwner("depot", "ada");
  expect(state.canDelete).toBe(true);
  await state.deleteUser();
  expect(ports.deleteUser).toHaveBeenCalledWith("bea", " bea@example.com ", {
    shop: "cleo",
    depot: "ada",
  });
  expect(ports.onUserGone).toHaveBeenCalledOnce();
  expect(state.isOpen).toBe(false);
  expect(state.deletedUser).toEqual(bea);
});

test.each([
  ["last_owner", 409],
  ["not_in_team", 422],
])(
  "SV-10.5 after %s the teams are read again, and an owner who left is asked for again",
  async (code, status) => {
    const readDeletionOutlook = vi
      .fn<() => Promise<DeletionOutlook>>()
      .mockResolvedValueOnce(outlookOf(teamOf("shop", "cleo"), teamOf("depot", "ada", "cleo")))
      .mockResolvedValueOnce(outlookOf(teamOf("shop", "cleo"), teamOf("depot", "ada")));
    const { state } = stateWith({
      readDeletionOutlook,
      deleteUser: async () => {
        throw refusal(code, status);
      },
    });
    await state.open(bea);
    state.confirmation = bea.email;
    state.chooseOwner("shop", "cleo");
    state.chooseOwner("depot", "cleo");
    await state.deleteUser();
    expect(readDeletionOutlook).toHaveBeenCalledTimes(2);
    expect(state.problem).toBe(`refused: ${code}`);
    expect(state.newOwnerIds).toEqual({ shop: "cleo" });
    expect(state.confirmation).toBe(bea.email);
    expect(state.isOpen).toBe(true);
    expect(state.canDelete).toBe(false);
    state.chooseOwner("depot", "ada");
    expect(state.canDelete).toBe(true);
  },
);

test("SV-10.5 without knowing what goes nothing can be deleted, until it is asked again", async () => {
  const readDeletionOutlook = vi
    .fn<() => Promise<DeletionOutlook>>()
    .mockRejectedValueOnce(refusal("internal", 500))
    .mockResolvedValueOnce(outlookOf());
  const { state } = stateWith({ readDeletionOutlook });
  await state.open(bea);
  state.confirmation = bea.email;
  expect(state.view).toEqual({ kind: "failed", reason: "refused: internal" });
  expect(state.canDelete).toBe(false);
  await state.readOutlook();
  expect(state.canDelete).toBe(true);
});

test("SV-10.5 an account that is gone says so, and the lists are read again", async () => {
  const gone = async () => {
    throw refusal("not_found", 404);
  };
  const beforeOpening = stateWith({ readDeletionOutlook: gone });
  await beforeOpening.state.open(bea);
  const whileOpen = stateWith({ deleteUser: gone });
  await whileOpen.state.open(bea);
  whileOpen.state.confirmation = bea.email;
  await whileOpen.state.deleteUser();
  for (const { ports, state } of [beforeOpening, whileOpen]) {
    expect(state.view).toEqual({ kind: "gone", reason: "refused: not_found" });
    expect(state.isOpen).toBe(true);
    expect(state.canDelete).toBe(false);
    expect(ports.onUserGone).toHaveBeenCalledOnce();
  }
});

test("SV-10.5 an answer for the account asked about before does not count", async () => {
  const answers: ((outlook: DeletionOutlook) => void)[] = [];
  const { state } = stateWith({
    readDeletionOutlook: () => new Promise((resolve) => answers.push(resolve)),
  });
  const first = state.open(bea);
  state.close();
  const second = state.open({ ...bea, id: "cleo" });
  answers[1]!(outlookOf());
  answers[0]!(outlookOf(teamOf("shop", "ada")));
  await Promise.all([first, second]);
  expect(state.view).toEqual({ kind: "ready", outlook: outlookOf() });
});

test("SV-10.1 who is signed out or no admin any more leaves the page from the dialog too", async () => {
  for (const [code, status, left] of [
    ["unauthenticated", 401, "onSignedOut"],
    ["forbidden", 403, "onAdminLost"],
  ] as const) {
    const { ports, state } = stateWith({
      deleteUser: async () => {
        throw refusal(code, status);
      },
    });
    await state.open(bea);
    state.confirmation = bea.email;
    await state.deleteUser();
    expect(ports[left]).toHaveBeenCalledOnce();
    expect(state.problem).toBeNull();
  }
});
