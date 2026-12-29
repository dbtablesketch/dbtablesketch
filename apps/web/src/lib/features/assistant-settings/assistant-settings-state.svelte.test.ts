// The Assistant section's state on fake requests (AI-01.1 to AI-01.3, AI-11.1, AI-11.2).
import { expect, test, vi } from "vitest";

import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
import type { AssistantSettings } from "#lib/server-api/assistant-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  AssistantSettingsState,
  type AssistantSettingsPorts,
} from "./assistant-settings-state.svelte.ts";

const workingSettings: AssistantSettings = {
  isEnabled: true,
  problem: null,
  kind: "openai_compatible",
  address: "https://api.example.com/v1",
  model: "example-model",
  isKeySet: true,
  maxAnswerTokens: 16_000,
  reasoningEffort: "",
  messagesPerDay: null,
  fieldsSetByEnvironment: [],
  lastFailure: null,
  recentUsage: { messages: 0, inputTokens: 0, outputTokens: 0 },
};

const typedKey = "provider key ".repeat(2);

async function loadedState(
  settings: Partial<AssistantSettings> = {},
  changedPorts: Partial<AssistantSettingsPorts> = {},
) {
  const loaded = { ...workingSettings, ...settings };
  const ports = {
    readSettings: vi.fn(async () => loaded),
    saveSettings: vi.fn(async () => loaded),
    sendTestRequest: vi.fn(async () => "example-model"),
    onForbidden: vi.fn(),
    ...changedPorts,
  };
  const state = new AssistantSettingsState(ports, "Not understood.");
  await state.load();
  return { state, ports };
}

test("AI-01.1 only changed fields are saved, and an empty limit is none", async () => {
  const { state, ports } = await loadedState({ messagesPerDay: 50 });
  expect(state.hasChanges).toBe(false);
  state.form.model = " other-model ";
  state.form.maxAnswerTokens = "32000";
  state.form.messagesPerDay = "";
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({
    model: "other-model",
    maxAnswerTokens: 32_000,
    messagesPerDay: null,
  });
  expect(state.isSavedNoticeShown).toBe(true);
});

test("AI-01.1 a number outside its bounds is refused without a request", async () => {
  const { state, ports } = await loadedState();
  for (const text of ["", "999", "128001", "1.5", "many"]) {
    state.form.maxAnswerTokens = text;
    await state.save();
    expect(state.fieldErrors.maxAnswerTokens, text).toBe(labels.maxAnswerTokensInvalid);
  }
  state.form.maxAnswerTokens = "16000";
  for (const text of ["0", "10001", "-1"]) {
    state.form.messagesPerDay = text;
    await state.save();
    expect(state.fieldErrors).toEqual({ messagesPerDay: labels.messagesPerDayInvalid });
  }
  expect(ports.saveSettings).not.toHaveBeenCalled();
});

test("AI-01.2 another provider needs the key again, or none", async () => {
  const { state, ports } = await loadedState();
  state.form.address = "https://api.example.net/v1";
  expect(state.isKeyNeededAgain).toBe(true);
  await state.save();
  expect(state.fieldErrors.key).toBe(labels.keyAgain);
  expect(ports.saveSettings).not.toHaveBeenCalled();

  state.form.isKeyForgotten = true;
  await state.save();
  expect(ports.saveSettings).toHaveBeenLastCalledWith({
    address: "https://api.example.net/v1",
    key: null,
  });

  state.form.kind = "anthropic";
  state.form.key = typedKey;
  await state.save();
  expect(ports.saveSettings).toHaveBeenLastCalledWith({ kind: "anthropic", key: typedKey });
  expect(state.form.key).toBe("");
});

test("AI-01.2 a key another instance key made unusable does not keep the assistant on", async () => {
  const { state, ports } = await loadedState({ isKeySet: false, problem: "key_required" });
  expect(state.testObstacle).toBe(labels.testNeedsKey);
  state.form.isEnabled = false;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ isEnabled: false });
});

test("AI-01.3 the fields of the environment are known", async () => {
  const { state } = await loadedState({ fieldsSetByEnvironment: ["key", "address"] });
  expect(state.isSetByEnvironment("address")).toBe(true);
  expect(state.isSetByEnvironment("model")).toBe(false);
});

test("AI-01.1 the server's errors stand at their fields, and any other above the form", async () => {
  const refusal = new AuthRequestError({
    code: "invalid_fields",
    message: "Some fields are not valid.",
    status: 422,
    fields: { address: { code: "address_invalid", message: "Enter an address." } },
  });
  const saveSettings = vi.fn(async (): Promise<AssistantSettings> => {
    throw refusal;
  });
  const { state } = await loadedState({}, { saveSettings });
  state.form.model = "other-model";
  await state.save();
  expect(state.fieldErrors).toEqual({ address: "Enter an address." });
  expect(state.formProblem).toBeNull();

  saveSettings.mockRejectedValueOnce(new Error("lost"));
  await state.save();
  expect(state.formProblem).toBe("Not understood.");
});

test("AI-11.2 a key and http together are warned about, and http alone is not", async () => {
  const { state } = await loadedState();
  expect(state.isKeyUnencrypted).toBe(false);
  state.form.address = " HTTP://localhost:11434/v1";
  expect(state.isKeyUnencrypted).toBe(true);
  state.form.isKeyForgotten = true;
  expect(state.isKeyUnencrypted).toBe(false);

  const withoutKey = await loadedState({ isKeySet: false, address: "http://localhost:11434/v1" });
  expect(withoutKey.state.isKeyUnencrypted).toBe(false);
  withoutKey.state.form.key = typedKey;
  expect(withoutKey.state.isKeyUnencrypted).toBe(true);
});

test("AI-11.1 a test request goes out while the assistant is off, but only for saved settings", async () => {
  const { state, ports } = await loadedState({ isEnabled: false });
  state.form.model = "other-model";
  expect(state.testObstacle).toBe(labels.testNeedsSave);
  await state.sendTest();
  expect(ports.sendTestRequest).not.toHaveBeenCalled();

  state.form.model = "example-model";
  await state.sendTest();
  expect(state.testResult).toEqual({ kind: "passed", model: "example-model" });

  const empty = await loadedState({ isEnabled: false, address: "", model: "" });
  expect(empty.state.testObstacle).toBe(labels.testNeedsProvider);
});

test("AI-11.1 a failed test says its step, what to do, and the provider's status and code", async () => {
  const failureLines = async (details: Record<string, unknown>) => {
    const { state } = await loadedState(
      {},
      {
        sendTestRequest: async () => {
          throw new AuthRequestError({
            code: "assistant_failed",
            message: "What to do.",
            status: 502,
            details,
          });
        },
      },
    );
    await state.sendTest();
    return state.testResult?.kind === "failed" ? state.testResult.lines : [];
  };
  expect(await failureLines({ step: "sign_in", status: 401, provider_code: "no_key" })).toEqual([
    labels.failedSteps.sign_in,
    "What to do.",
    labels.providerStatusAndCode(401, "no_key"),
  ]);
  expect(await failureLines({ step: "connect", status: 307, provider_code: null })).toEqual([
    labels.failedSteps.connect,
    "What to do.",
    labels.providerStatus(307),
  ]);
  expect(await failureLines({ step: "context", status: null, provider_code: null })).toEqual([
    labels.failedSteps.context,
    "What to do.",
  ]);
});

test("AI-01.1 a person who is not the admin any more leaves the page", async () => {
  const forbidden = new AuthRequestError({ code: "forbidden", message: "No.", status: 403 });
  const { state, ports } = await loadedState(
    {},
    {
      sendTestRequest: async () => {
        throw forbidden;
      },
    },
  );
  await state.sendTest();
  expect(ports.onForbidden).toHaveBeenCalledOnce();
  expect(state.testResult).toBeNull();
});
