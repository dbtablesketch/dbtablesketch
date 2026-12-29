// The client of one's own API tokens and a team's on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { ApiTokensClient } from "./api-tokens-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

const answeredToken = {
  id: "one",
  name: "Backup script",
  team_id: "shop",
  scope: "read",
  last_characters: "ab12",
  created_at: "2026-12-29T10:00:00Z",
  expires_at: "2027-03-29T10:00:00Z",
  last_used_at: null,
};

const storedToken = {
  id: "one",
  name: "Backup script",
  teamId: "shop",
  scope: "read",
  lastCharacters: "ab12",
  createdAt: "2026-12-29T10:00:00Z",
  expiresAt: "2027-03-29T10:00:00Z",
  lastUsedAt: null,
};

function clientAnswering(status: number, body: unknown) {
  const requests: Array<{ path: string; init: RequestInit }> = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init: init ?? {} });
    return new Response(body === null ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { requests, client: new ApiTokensClient(clientMessages, fetchFunction) };
}

test("AP-01.8 the list has each token under the page's names", async () => {
  const { client, requests } = clientAnswering(200, [answeredToken]);
  expect(await client.listOwnTokens()).toEqual([storedToken]);
  expect(requests.map(({ path, init }) => [init.method, path])).toEqual([
    ["GET", "/api/account/tokens"],
  ]);
});

test("AP-01.1 making a token sends its four fields and the password, if there is one", async () => {
  const { client, requests } = clientAnswering(201, { ...answeredToken, token: "the-text" });
  const newToken = {
    name: "Backup script",
    teamId: null,
    scope: "read",
    lifetimeInDays: 90,
  } as const;
  expect(await client.makeToken({ ...newToken, currentPassword: "typed" })).toEqual({
    text: "the-text",
    stored: storedToken,
  });
  await client.makeToken(newToken);
  const fields = {
    name: "Backup script",
    team_id: null,
    scope: "read",
    expires_in_days: 90,
  };
  expect(requests.map(({ init }) => JSON.parse(String(init.body)))).toEqual([
    { ...fields, current_password: "typed" },
    fields,
  ]);
  expect(requests.map(({ path }) => path)).toEqual(["/api/account/tokens", "/api/account/tokens"]);
});

test("AP-01.7 revoking names the token in the address", async () => {
  const { client, requests } = clientAnswering(204, null);
  await client.revokeOwnToken("one/two");
  expect(requests[0]?.init.method).toBe("DELETE");
  expect(requests[0]?.path).toBe("/api/account/tokens/one%2Ftwo");
});

test("AP-01.8 an answer of another shape is a failure", async () => {
  const { client } = clientAnswering(200, { tokens: [] });
  await expect(client.listOwnTokens()).rejects.toMatchObject({ code: "unexpected_answer" });
  await expect(
    client.makeToken({ name: "Script", teamId: null, scope: "read", lifetimeInDays: 30 }),
  ).rejects.toMatchObject({ code: "unexpected_answer" });
});

test("AP-01.7 a team's list says whose each token is, and revoking names the team and the token", async () => {
  const person = { id: "bea", name: "Bea Member" };
  const { client, requests } = clientAnswering(200, [{ ...answeredToken, person }]);
  expect(await client.listTeamTokens("shop/1")).toEqual([{ ...storedToken, person }]);
  const revoking = clientAnswering(204, null);
  await revoking.client.revokeTeamToken("shop/1", "one/two");
  expect([...requests, ...revoking.requests].map(({ path, init }) => [init.method, path])).toEqual([
    ["GET", "/api/teams/shop%2F1/tokens"],
    ["DELETE", "/api/teams/shop%2F1/tokens/one%2Ftwo"],
  ]);
});
