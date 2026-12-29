import { expect, test, vi } from "vitest";

import type { TeamApiToken } from "#lib/server-api/api-tokens-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { TeamApiTokensState, type TeamApiTokensPorts } from "./team-api-tokens-state.svelte.ts";

const now = Date.parse("2026-12-29T10:00:00Z");

function tokenOf(personId: string, expiresAt = "2027-03-01T10:00:00Z"): TeamApiToken {
  return {
    id: `token-of-${personId}`,
    name: "Report",
    teamId: "shop",
    scope: "read",
    lastCharacters: "ab12",
    createdAt: "2026-12-01T10:00:00Z",
    expiresAt,
    lastUsedAt: null,
    person: { id: personId, name: `Person ${personId}` },
  };
}

const ofBea = tokenOf("bea");
const ofCleo = tokenOf("cleo");

function refusalOf(code: string, status: number): AuthRequestError {
  return new AuthRequestError({ code, message: `The server says ${code}.`, status });
}

function stateWith(changes: Partial<TeamApiTokensPorts> = {}) {
  const ports = {
    readTeamName: vi.fn(async () => "Online shop"),
    listTokens: vi.fn(async () => [ofBea, ofCleo]),
    revokeToken: vi.fn(async () => undefined),
    onSignedOut: vi.fn(),
    ...changes,
  };
  return { state: new TeamApiTokensState("cleo", ports, "Not understood.", () => now), ports };
}

test("AP-01.7 the list tells one's own tokens and expired ones from the others", async () => {
  const { state } = stateWith();
  await state.load();
  expect(state.view).toEqual({ kind: "ready", tokens: [ofBea, ofCleo] });
  expect(state.teamName).toBe("Online shop");
  expect([ofBea, ofCleo].map((token) => state.isOwn(token))).toEqual([false, true]);
  expect(state.isExpired(ofBea)).toBe(false);
  expect(state.isExpired(tokenOf("bea", "2026-12-29T10:00:00Z"))).toBe(true);
});

test("AP-01.7 revoking takes only that token off the list", async () => {
  const { state, ports } = stateWith();
  await state.load();
  state.revocation.ask(ofBea);
  await state.revocation.revoke();
  expect(ports.revokeToken).toHaveBeenCalledExactlyOnceWith("token-of-bea");
  expect(state.view).toEqual({ kind: "ready", tokens: [ofCleo] });
  expect(state.revocation.revokedName).toBe("Report");
});

test("AP-01.7 a member reads why there is no list, with the name of the team", async () => {
  const { state } = stateWith({
    listTokens: async () => {
      throw refusalOf("forbidden", 403);
    },
  });
  await state.load();
  expect(state.view).toEqual({ kind: "refused", reason: "The server says forbidden." });
  expect(state.teamName).toBe("Online shop");
});

test("AP-01.7 whoever stops running the team while the question is open sees no list any more", async () => {
  const { state } = stateWith({
    revokeToken: async () => {
      throw refusalOf("forbidden", 403);
    },
  });
  await state.load();
  state.revocation.ask(ofBea);
  await state.revocation.revoke();
  expect(state.view).toEqual({ kind: "refused", reason: "The server says forbidden." });
  expect([state.revocation.token, state.revocation.revokedName]).toEqual([null, null]);
});

test("AP-01.7 a team one is not in, an ended session and another failure are told apart", async () => {
  let refusal = refusalOf("not_found", 404);
  const { state, ports } = stateWith({
    readTeamName: async () => {
      throw refusal;
    },
  });
  await state.load();
  expect(state.view).toEqual({ kind: "not-found" });
  expect(ports.listTokens).not.toHaveBeenCalled();
  refusal = refusalOf("internal", 500);
  await state.load();
  expect(state.view).toEqual({ kind: "failed", reason: "The server says internal." });
  refusal = refusalOf("unauthenticated", 401);
  await state.load();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
});
