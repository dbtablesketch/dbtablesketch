// The clients of a person's own AI key and of what the admin decides about them, on a fake `fetch`.
import { expect, test } from "vitest";

import { OwnAiKeyClient } from "./own-ai-key-client.ts";
import { OwnKeyRulesClient } from "./own-key-rules-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
const typedKey = "provider key ".repeat(2);

function answering(answer: () => Response) {
  const requests: { path: string; method: string | undefined; body: unknown }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    requests.push({ path: String(path), method: init?.method, body });
    return answer();
  }) as typeof fetch;
  return { fetchFunction, requests };
}

const settingsAnswer = {
  providers: [
    { id: "openai", name: "OpenAI", host: "api.openai.com", is_encrypted: true },
    { id: "local", name: "Local models", host: "localhost:11434", is_encrypted: false },
  ],
  provider: "local",
  model: "example-model",
  key_set: true,
  uses_instance: false,
  instance_provider: { host: "api.example.com", model: "server-model" },
  rest_reason: "address_gone",
  last_failure: { at: "2027-01-01T08:00:00Z", status: 401, code: "assistant_key_refused" },
};

test("AI-13.1 the settings are read in the app's words", async () => {
  const { fetchFunction, requests } = answering(() => Response.json(settingsAnswer));
  expect(await new OwnAiKeyClient(clientMessages, fetchFunction).readSettings()).toEqual({
    providers: [
      { id: "openai", name: "OpenAI", host: "api.openai.com", isEncrypted: true },
      { id: "local", name: "Local models", host: "localhost:11434", isEncrypted: false },
    ],
    provider: "local",
    model: "example-model",
    isKeySet: true,
    usesInstance: false,
    instanceProvider: { host: "api.example.com", model: "server-model" },
    restReason: "address_gone",
    lastFailure: { at: "2027-01-01T08:00:00Z", status: 401, code: "assistant_key_refused" },
  });
  expect(requests).toEqual([{ path: "/api/account/assistant-key", method: "GET", body: null }]);
});

test("AI-13.1 a save sends the key only when one was typed", async () => {
  const { fetchFunction, requests } = answering(() => Response.json(settingsAnswer));
  const client = new OwnAiKeyClient(clientMessages, fetchFunction);
  const save = { provider: "openai", model: "example-model", usesInstance: true };
  await client.saveSettings(save);
  await client.saveSettings({ ...save, key: typedKey });
  const sent = { provider: "openai", model: "example-model", uses_instance: true };
  expect(requests.map(({ body }) => body)).toEqual([sent, { ...sent, key: typedKey }]);
});

test("AI-13.8 the test answers its model, and the key is deleted without an answer", async () => {
  const passing = answering(() => Response.json({ model: "example-model" }));
  const client = new OwnAiKeyClient(clientMessages, passing.fetchFunction);
  expect(await client.sendTestRequest()).toBe("example-model");
  const deleting = answering(() => new Response(null, { status: 204 }));
  await new OwnAiKeyClient(clientMessages, deleting.fetchFunction).deleteKey();
  expect([...passing.requests, ...deleting.requests]).toEqual([
    { path: "/api/account/assistant-key/test", method: "POST", body: null },
    { path: "/api/account/assistant-key", method: "DELETE", body: null },
  ]);
});

test("AI-13.5 the admin's rules are two fields of the assistant's settings, and only what changed is sent", async () => {
  const { fetchFunction, requests } = answering(() =>
    Response.json({
      enabled: false,
      own_keys_allowed: false,
      own_key_addresses: [
        {
          id: "an-id",
          name: "Company models",
          kind: "anthropic",
          address: "https://models.example.com",
          people_count: 2,
        },
      ],
      set_by_environment: ["own_keys_allowed"],
    }),
  );
  const client = new OwnKeyRulesClient(clientMessages, fetchFunction);
  const company = {
    id: "an-id",
    name: "Company models",
    kind: "anthropic" as const,
    address: "https://models.example.com",
  };
  expect(await client.readRules()).toEqual({
    areAllowed: false,
    addresses: [{ ...company, peopleCount: 2 }],
    isAllowedSetByEnvironment: true,
    areAddressesSetByEnvironment: false,
  });
  await client.saveRules({ areAllowed: true });
  await client.saveRules({ addresses: [company] });
  expect(requests.slice(1)).toEqual([
    { path: "/api/instance/assistant", method: "PUT", body: { own_keys_allowed: true } },
    { path: "/api/instance/assistant", method: "PUT", body: { own_key_addresses: [company] } },
  ]);
});
