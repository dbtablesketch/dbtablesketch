// The state of a person's own AI key on fake requests (AI-13.1, AI-13.4, AI-13.5, AI-13.8).
import { expect, test, vi } from "vitest";

import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";
import { ownAiKeyMessages as labels } from "#lib/i18n/own-ai-key-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { OwnKeyState, type OwnKeyPorts, type OwnKeySettings } from "./own-key-state.svelte.ts";

const settingsWithKey: OwnKeySettings = {
  providers: [
    { id: "openai", name: "OpenAI", host: "api.openai.com", isEncrypted: true },
    { id: "anthropic", name: "Anthropic", host: "api.anthropic.com", isEncrypted: true },
  ],
  provider: "anthropic",
  model: "example-model",
  isKeySet: true,
  usesInstance: false,
  instanceProvider: { host: "api.example.com", model: "server-model" },
  restReason: null,
  lastFailure: null,
};

const withoutKey = { provider: null, model: "", isKeySet: false };
const typedKey = "provider key ".repeat(2);

async function loadedState(
  settings: Partial<OwnKeySettings> = {},
  changedPorts: Partial<OwnKeyPorts> = {},
) {
  const loaded = { ...settingsWithKey, ...settings };
  const ports = {
    readSettings: vi.fn(async () => loaded),
    saveSettings: vi.fn(async () => settingsWithKey),
    deleteKey: vi.fn(async () => {}),
    sendTestRequest: vi.fn(async () => "example-model"),
    ...changedPorts,
  };
  const state = new OwnKeyState(ports, "Not understood.");
  await state.load();
  return { state, ports };
}

test("AI-13.1 a first key needs a provider, a model and the key, and is not kept in the form", async () => {
  const { state, ports } = await loadedState(withoutKey);
  expect(state.isKeyFieldShown).toBe(true);
  expect(state.hasChanges).toBe(false);
  state.form.key = typedKey;
  await state.save();
  expect(state.fieldErrors).toEqual({
    provider: labels.providerRequired,
    model: labels.modelRequired,
  });
  state.form.key = "";
  state.form.provider = "anthropic";
  state.form.model = " example-model ";
  await state.save();
  expect(state.fieldErrors).toEqual({ key: labels.keyRequired });
  expect(ports.saveSettings).not.toHaveBeenCalled();

  state.form.key = typedKey;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({
    provider: "anthropic",
    model: "example-model",
    usesInstance: false,
    key: typedKey,
  });
  expect(state.form.key).toBe("");
  expect(state.isKeyFieldShown).toBe(false);
  expect(state.notice).toBe(labels.saved);
});

test("AI-13.1 another model keeps the key, and another provider asks for one", async () => {
  const { state, ports } = await loadedState();
  state.form.model = "other-model";
  await state.save();
  expect(ports.saveSettings).toHaveBeenLastCalledWith({
    provider: "anthropic",
    model: "other-model",
    usesInstance: false,
  });

  state.form.provider = "openai";
  expect(state.isKeyFieldShown).toBe(true);
  expect(state.keyHint).toBe(labels.keyForOtherProvider);
  await state.save();
  expect(state.fieldErrors).toEqual({ key: labels.keyRequired });
  expect(ports.saveSettings).toHaveBeenCalledOnce();
});

test("AI-13.1 Replace asks for a new key, and the saved one can be kept after all", async () => {
  const { state } = await loadedState();
  state.isReplacingKey = true;
  state.form.key = typedKey;
  expect(state.isKeyNeeded).toBe(false);
  expect(state.hasChanges).toBe(true);
  state.keepSavedKey();
  expect(state.isKeyFieldShown).toBe(false);
  expect(state.hasChanges).toBe(false);
});

test("AI-13.4 the switch for the server's AI is saved with the key kept", async () => {
  const { state, ports } = await loadedState(
    {},
    { saveSettings: vi.fn(async () => ({ ...settingsWithKey, usesInstance: true })) },
  );
  state.form.usesInstance = true;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({
    provider: "anthropic",
    model: "example-model",
    usesInstance: true,
  });
  expect(state.notice).toBe(labels.savedForLater);
});

test("AI-13.5 turned off, nothing is saved or tested, and the key can be deleted", async () => {
  const { state, ports } = await loadedState({ restReason: "own_keys_off" });
  state.form.model = "other-model";
  await state.save();
  await state.sendTest();
  expect(ports.saveSettings).not.toHaveBeenCalled();
  expect(ports.sendTestRequest).not.toHaveBeenCalled();
  expect(await state.deleteKey()).toBeNull();
  expect(state.saved).toMatchObject({ ...withoutKey, restReason: "own_keys_off" });
  expect(state.notice).toBe(labels.deleted);
});

test("AI-13.5 with its address gone no provider is chosen, and a new key is asked for", async () => {
  const { state } = await loadedState({ provider: "company", restReason: "address_gone" });
  expect(state.form.provider).toBe("");
  expect(state.isKeyFieldShown).toBe(true);
  expect(state.testObstacle).toBe(labels.testNeedsKey);
});

test("AI-13.2 a key that has to be entered again cannot be kept", async () => {
  const { state, ports } = await loadedState({ restReason: "key_required" });
  expect(state.isKeyNeeded).toBe(true);
  state.form.model = "other-model";
  await state.save();
  expect(state.fieldErrors).toEqual({ key: labels.keyRequired });
  expect(ports.saveSettings).not.toHaveBeenCalled();
});

test("AI-13.1 the server's errors stand at their fields, and any other above the form", async () => {
  const refusal = new AuthRequestError({
    code: "invalid_fields",
    message: "Some fields are not valid.",
    status: 422,
    fields: { key: { code: "key_required", message: "Enter the key." } },
  });
  const saveSettings = vi.fn(async (): Promise<OwnKeySettings> => {
    throw refusal;
  });
  const { state } = await loadedState({}, { saveSettings });
  state.form.model = "other-model";
  await state.save();
  expect(state.fieldErrors).toEqual({ key: "Enter the key." });
  expect(state.isKeyFieldShown).toBe(true);
  expect(state.formProblem).toBeNull();

  saveSettings.mockRejectedValueOnce(new Error("lost"));
  await state.save();
  expect(state.formProblem).toBe("Not understood.");
});

test("AI-13.1 a deletion that failed leaves the key and says why", async () => {
  const deleteKey = async () => {
    throw new Error("lost");
  };
  const { state } = await loadedState({}, { deleteKey });
  expect(await state.deleteKey()).toBe("Not understood.");
  expect(state.saved?.isKeySet).toBe(true);
  expect(state.busyWith).toBeNull();
});

test("AI-13.8 a test request goes out for the saved key alone and shows its step", async () => {
  const sendTestRequest = vi.fn(async (): Promise<string> => "example-model");
  const { state } = await loadedState({}, { sendTestRequest });
  state.form.model = "other-model";
  expect(state.testObstacle).toBe(assistantSettingsMessages.testNeedsSave);
  await state.sendTest();
  expect(sendTestRequest).not.toHaveBeenCalled();

  state.form.model = "example-model";
  await state.sendTest();
  expect(state.testResult).toEqual({ kind: "passed", model: "example-model" });

  sendTestRequest.mockRejectedValueOnce(
    new AuthRequestError({
      code: "assistant_failed",
      message: "What to do.",
      status: 502,
      details: { step: "sign_in", status: 401, provider_code: "no_key" },
    }),
  );
  await state.sendTest();
  expect(state.testResult).toEqual({
    kind: "failed",
    lines: [
      assistantSettingsMessages.failedSteps.sign_in,
      "What to do.",
      assistantSettingsMessages.providerStatusAndCode(401, "no_key"),
    ],
  });
});

test("AI-13.5 AI-13.6 while own keys are off there is something to show only with a key to delete", async () => {
  const off = { restReason: "own_keys_off" as const };
  const { state } = await loadedState({ ...withoutKey, ...off });
  expect(state.hasNothingToShow).toBe(true);
  const { state: stateWithKey } = await loadedState(off);
  expect(stateWithKey.hasNothingToShow).toBe(false);
  // What was just done stays to be read.
  await stateWithKey.deleteKey();
  expect(stateWithKey.hasNothingToShow).toBe(false);
  expect(stateWithKey.notice).toBe(labels.deleted);
});

test("AI-13.1 a provider without encryption is told as soon as it is chosen", async () => {
  const local = { id: "local", name: "Local models", host: "localhost:11434", isEncrypted: false };
  const { state } = await loadedState({ providers: [...settingsWithKey.providers, local] });
  expect(state.isUnencrypted).toBe(false);
  state.form.provider = "local";
  expect(state.isUnencrypted).toBe(true);
});

test("AI-13.8 a test that fails at the connection says nothing of an address, which only the admin has", async () => {
  const { state } = await loadedState(
    {},
    {
      sendTestRequest: async () => {
        throw new AuthRequestError({
          code: "assistant_failed",
          message: "Check the address.",
          status: 502,
          details: { step: "connect", status: null, provider_code: null },
        });
      },
    },
  );
  await state.sendTest();
  expect(state.testResult).toEqual({
    kind: "failed",
    lines: [assistantSettingsMessages.failedSteps.connect, labels.failedTest("connect", null)],
  });
});
