import { expect, test, vi } from "vitest";

import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { Team } from "#lib/server-api/teams-client.ts";

import { ApiTokensState, type ApiTokensPorts } from "./api-tokens-state.svelte.ts";

const now = Date.parse("2026-12-29T10:00:00Z");
const shop: Team = { id: "shop", name: "Online shop", role: "member" };

function tokenNamed(name: string, changes: Partial<ApiToken> = {}): ApiToken {
  return {
    id: name,
    name,
    teamId: null,
    scope: "read",
    lastCharacters: "ab12",
    createdAt: "2026-12-01T10:00:00Z",
    expiresAt: "2027-03-01T10:00:00Z",
    lastUsedAt: null,
    ...changes,
  };
}

const report = tokenNamed("Report", { teamId: "shop" });
const backup = tokenNamed("Backup");

function refusalOf(code: string, status: number): AuthRequestError {
  return new AuthRequestError({ code, message: `The server says ${code}.`, status });
}

function stateWith(changes: Partial<ApiTokensPorts> = {}) {
  const ports = {
    listTokens: vi.fn(async () => [report, backup]),
    listTeams: vi.fn(async () => [shop]),
    readApiAccess: vi.fn(async () => ({ isOpen: true, publicUrl: null })),
    revokeToken: vi.fn(async () => undefined),
    onSignedOut: vi.fn(),
    ...changes,
  };
  return { state: new ApiTokensState(ports, "Not understood.", () => now), ports };
}

function listedNames(state: ApiTokensState): string[] {
  return state.view.kind === "ready" ? state.view.tokens.map(({ name }) => name) : [];
}

test("AP-01.8 a token names its place, and one just made is listed first", async () => {
  const { state } = stateWith();
  await state.load();
  expect(state.placeNameOf(report)).toBe("Online shop");
  expect(state.placeNameOf(backup)).toBe("Personal");
  expect(state.placeNameOf(tokenNamed("Other", { teamId: "gone" }))).toBe("A team");
  state.add(tokenNamed("Newest"));
  expect(listedNames(state)).toEqual(["Newest", "Report", "Backup"]);
});

test("AP-01.8 a token is expired from its last moment on", () => {
  const { state } = stateWith();
  expect(state.isExpired(tokenNamed("Past", { expiresAt: "2026-12-29T10:00:00Z" }))).toBe(true);
  expect(state.isExpired(tokenNamed("Left", { expiresAt: "2026-12-29T10:00:01Z" }))).toBe(false);
});

test("AP-10.8 the list says whether the API is on", async () => {
  const { state } = stateWith({
    readApiAccess: async () => ({ isOpen: false, publicUrl: null }),
  });
  await state.load();
  expect(state.view).toMatchObject({ kind: "ready", apiAccess: { isOpen: false } });
});

test("AP-01.8 nothing is revoked before the question is answered", async () => {
  const { state, ports } = stateWith();
  await state.load();
  state.revocation.ask(report);
  state.revocation.cancel();
  await state.revocation.revoke();
  expect(ports.revokeToken).not.toHaveBeenCalled();
  expect(listedNames(state)).toEqual(["Report", "Backup"]);

  state.revocation.ask(report);
  await state.revocation.revoke();
  expect(ports.revokeToken).toHaveBeenCalledExactlyOnceWith("Report");
  expect(listedNames(state)).toEqual(["Backup"]);
  expect([state.revocation.token, state.revocation.revokedName]).toEqual([null, "Report"]);
});

test("AP-01.8 a token that is gone already leaves the list, and another failure keeps it", async () => {
  const refusals = [refusalOf("internal", 500), refusalOf("not_found", 404)];
  const { state } = stateWith({
    revokeToken: async () => {
      throw refusals.shift();
    },
  });
  await state.load();
  state.revocation.ask(report);
  await state.revocation.revoke();
  expect(state.revocation.problem).toBe("The server says internal.");
  expect(state.revocation.token).toEqual(report);
  expect(listedNames(state)).toEqual(["Report", "Backup"]);
  await state.revocation.revoke();
  expect(state.revocation.problem).toBeNull();
  expect(listedNames(state)).toEqual(["Backup"]);
});

test("AP-01.8 a session that ended leads to signing in, and another failure can be tried again", async () => {
  let status = 401;
  const { state, ports } = stateWith({
    listTokens: async () => {
      throw refusalOf("refused", status);
    },
  });
  await state.load();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
  status = 500;
  await state.load();
  expect(state.view).toEqual({ kind: "failed", reason: "The server says refused." });
});
