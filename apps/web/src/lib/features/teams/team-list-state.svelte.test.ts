// The list of teams and making one, on fake requests (TM-01.1).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { Team } from "#lib/server-api/teams-client.ts";

import { TeamListState, type TeamListPorts } from "./team-list-state.svelte.ts";

const team: Team = { id: "shop", name: "Shop", role: "owner" };

function stateWith(changes: Partial<TeamListPorts> = {}) {
  const ports = {
    listTeams: vi.fn(async () => [team]),
    createTeam: vi.fn(async () => team),
    onCreated: vi.fn(),
    onSignedOut: vi.fn(),
    ...changes,
  };
  return { state: new TeamListState(ports, "Not understood."), ports };
}

test("TM-01.1 the teams are listed, and a new one opens", async () => {
  const { state, ports } = stateWith();
  await state.load();
  expect(state.view).toEqual({ kind: "ready", teams: [team] });
  await state.create("Shop");
  expect(ports.createTeam).toHaveBeenCalledWith("Shop");
  expect(ports.onCreated).toHaveBeenCalledWith(team);
});

test("TM-01.1 a refused name is said under it, and any other failure above the form", async () => {
  const failures = [
    new AuthRequestError({
      code: "invalid_fields",
      message: "Some fields are not valid.",
      status: 422,
      fields: { name: { code: "name_required", message: "Enter a name." } },
    }),
    new Error("broken"),
  ];
  const { state, ports } = stateWith({
    createTeam: async () => {
      throw failures.shift();
    },
  });
  await state.create("");
  expect([state.nameError, state.problem]).toEqual(["Enter a name.", null]);
  await state.create("Shop");
  expect([state.nameError, state.problem]).toEqual([null, "Not understood."]);
  expect(ports.onCreated).not.toHaveBeenCalled();
});

test("TM-01.1 a session that ended leads to signing in, and another failure can be tried again", async () => {
  let status = 401;
  const { state, ports } = stateWith({
    listTeams: async () => {
      throw new AuthRequestError({ code: "refused", message: "No answer.", status });
    },
  });
  await state.load();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
  status = 500;
  await state.load();
  expect(state.view).toEqual({ kind: "failed", reason: "No answer." });
});

test("DM-06.1 a team just made is listed by name on a page that stays open", async () => {
  const { state } = stateWith();
  await state.load();
  const added: Team = { id: "blog", name: "Blog", role: "owner" };
  state.add(added);
  expect(state.view).toEqual({ kind: "ready", teams: [added, team] });
});
