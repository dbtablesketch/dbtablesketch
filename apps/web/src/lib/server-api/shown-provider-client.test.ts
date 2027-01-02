// Where a person's questions go, read on a fake `fetch`.
import { expect, test } from "vitest";

import { ShownProviderClient } from "./shown-provider-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
const user = { id: "an-account", name: "Shibbir", email: "shibbir@example.com", role: "member" };

function clientAnswering(status: number, body: unknown) {
  const paths: string[] = [];
  const fetchFunction = (async (path: RequestInfo | URL) => {
    paths.push(String(path));
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { client: new ShownProviderClient(clientMessages, fetchFunction), paths };
}

test("AI-01.6 the host and the model come with the account they are for", async () => {
  const provider = { host: "api.example.com:8443", model: "example-model" };
  const { client, paths } = clientAnswering(200, { user, assistant: provider });
  expect(await client.readAssistantAccess()).toEqual({
    shownProvider: { accountId: "an-account", provider, messagesLeft: null },
    canUseOwnKey: false,
  });
  expect(paths).toEqual(["/api/auth/session"]);
});

test.each([
  ["own", false, "own"],
  ["instance", true, "instance"],
  // Nobody may use their own, so there is nothing to tell apart.
  ["instance", false, undefined],
])(
  "AI-13.4 the key owner %s, with a choice: %s, shows as %s",
  async (keyOwner, canChoose, shown) => {
    const assistant = { host: "api.example.com", model: "m", key_owner: keyOwner };
    const { client } = clientAnswering(200, {
      user,
      assistant,
      ...(canChoose ? { can_use_own_ai_key: true } : {}),
    });
    const { shownProvider, canUseOwnKey } = await client.readAssistantAccess();
    expect(shownProvider?.provider.keyOwner).toBe(shown);
    expect(canUseOwnKey).toBe(canChoose);
  },
);

test("AI-13.6 without an assistant it says whether a key of one's own would bring one", async () => {
  const { client } = clientAnswering(200, { user, can_use_own_ai_key: true });
  expect(await client.readAssistantAccess()).toEqual({ shownProvider: null, canUseOwnKey: true });
});

test("AI-11.6 the messages left today come with it, none among them", async () => {
  for (const messagesLeft of [3, 0]) {
    const assistant = { host: "api.example.com", model: "m", messages_left: messagesLeft };
    const { client } = clientAnswering(200, { user, assistant });
    expect(await client.readAssistantAccess()).toMatchObject({ shownProvider: { messagesLeft } });
  }
});

test.each([
  ["while the assistant is off", 200, { user }],
  ["for an answer without a model", 200, { user, assistant: { host: "api.example.com" } }],
  [
    "for somebody who is signed out",
    401,
    { error: { code: "unauthenticated", message: "Sign in." } },
  ],
])("AI-01.4 there is none %s", async (_name, status, body) => {
  expect(await clientAnswering(status, body).client.readAssistantAccess()).toEqual({
    shownProvider: null,
    canUseOwnKey: false,
  });
});

test("AI-01.4 a server that fails is no assistant that is off", async () => {
  const { client } = clientAnswering(500, { error: { code: "internal", message: "It failed." } });
  await expect(client.readAssistantAccess()).rejects.toThrow("It failed.");
});
