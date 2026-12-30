// The client of the assistant's settings on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { AssistantSettingsClient } from "./assistant-settings-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

const wireSettings = {
  enabled: true,
  problem: "key_required",
  kind: "anthropic",
  address: "https://api.example.com/v1",
  model: "example-model",
  key_set: false,
  max_answer_tokens: 32_000,
  reasoning_effort: "",
  messages_per_day: 50,
  set_by_environment: ["model", "a_later_field"],
  last_failure: { at: "2026-12-30T09:30:00Z", status: 401, code: "assistant_key_refused" },
  last_30_days: { messages: 128, input_tokens: 3_950_400, output_tokens: 86_200 },
};

function clientAnswering(status: number, body: unknown) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      method: init?.method ?? "GET",
      path: String(path),
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { client: new AssistantSettingsClient(clientMessages, fetchFunction), requests };
}

test("AI-01.1, AI-11.8 the settings are read with the last failure, the numbers and what the environment sets", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  expect(await client.readSettings()).toEqual({
    isEnabled: true,
    problem: "key_required",
    kind: "anthropic",
    address: "https://api.example.com/v1",
    model: "example-model",
    isKeySet: false,
    maxAnswerTokens: 32_000,
    reasoningEffort: "",
    messagesPerDay: 50,
    fieldsSetByEnvironment: ["model"],
    lastFailure: { at: "2026-12-30T09:30:00Z", status: 401, code: "assistant_key_refused" },
    recentUsage: { messages: 128, inputTokens: 3_950_400, outputTokens: 86_200 },
  });
  expect(requests).toEqual([{ method: "GET", path: "/api/instance/assistant", body: null }]);
});

test("AI-01.1 a save sends only the changed fields under the server's names", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  await client.saveSettings({ key: null, maxAnswerTokens: 8000, messagesPerDay: null });
  expect(requests).toEqual([
    {
      method: "PUT",
      path: "/api/instance/assistant",
      body: { key: null, max_answer_tokens: 8000, messages_per_day: null },
    },
  ]);
});

test("AI-11.1 a test request answers the model, and a failed one its step, status and code", async () => {
  const passing = clientAnswering(200, { model: "example-model" });
  expect(await passing.client.sendTestRequest()).toBe("example-model");
  expect(passing.requests).toEqual([
    { method: "POST", path: "/api/instance/assistant/test", body: null },
  ]);

  const error = {
    code: "assistant_failed",
    message: "The provider refused the key.",
    step: "sign_in",
    status: 401,
    provider_code: "invalid_api_key",
  };
  const failing = clientAnswering(502, { error });
  await expect(failing.client.sendTestRequest()).rejects.toMatchObject({
    code: "assistant_failed",
    status: 502,
    details: { step: "sign_in", status: 401, provider_code: "invalid_api_key" },
  });
});
