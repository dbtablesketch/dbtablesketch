// The sample provider of the design preview's Assistant section (AI-01, AI-11), kept in the page:
// nothing is asked of a server or a provider and nothing outlives a reload.
import type { AssistantSettingsPorts } from "#lib/features/assistant-settings/assistant-settings-state.svelte.ts";
import type { AssistantSettings } from "#lib/server-api/assistant-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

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
  recentUsage: { messages: 128, inputTokens: 3_950_400, outputTokens: 86_200 },
};

/** The settings each state starts with; those not here start with settings that work. */
const settingsByView: Record<string, AssistantSettings> = {
  off: {
    ...workingSettings,
    isEnabled: false,
    address: "",
    model: "",
    isKeySet: false,
    recentUsage: { messages: 0, inputTokens: 0, outputTokens: 0 },
  },
  unencrypted: { ...workingSettings, address: "http://models.example.com:8000/v1" },
  environment: {
    ...workingSettings,
    kind: "anthropic",
    fieldsSetByEnvironment: ["isEnabled", "kind", "address", "model", "key"],
  },
  "key-again": { ...workingSettings, isKeySet: false, problem: "key_required" },
  "last-failure": {
    ...workingSettings,
    messagesPerDay: 50,
    lastFailure: { at: "2026-12-30T09:30:00Z", status: 402, code: "assistant_out_of_credit" },
  },
};

type TestFailure = {
  step: string;
  message: string;
  status: number | null;
  provider_code: string | null;
};

/** The failed test of each step, as the server answers it. */
const testFailures: Record<string, TestFailure> = {
  "test-failed-connect": {
    step: "connect",
    message:
      "This server could not connect to the provider. Check the address, and whether this server may reach it.",
    status: null,
    provider_code: null,
  },
  "test-failed-tls": {
    step: "tls",
    message:
      "There is no secure connection to the provider: its certificate is not trusted or is for another host, or the address needs http.",
    status: null,
    provider_code: null,
  },
  "test-failed-sign-in": {
    step: "sign_in",
    message: "The provider refused the key, or asks for one. Enter a key that may use this model.",
    status: 401,
    provider_code: "invalid_api_key",
  },
  "test-failed-model": {
    step: "model",
    message:
      "The provider has no such model, or nothing at this address. Check the model, and whether the address ends as the provider says, usually in /v1.",
    status: 404,
    provider_code: "model_not_found",
  },
  "test-failed-tools": {
    step: "tools",
    message:
      "The model answered but did not call the tool it was given. Choose a model that can call tools.",
    status: null,
    provider_code: null,
  },
  "test-failed-context": {
    step: "context",
    message:
      "The model did not know the word at the beginning of the request, so it reads less than it is sent. Give it a longer context on your server, or choose another model.",
    status: null,
    provider_code: null,
  },
};

/** The requests of the section on the sample provider. */
export function previewAssistantPorts(viewName: string): AssistantSettingsPorts {
  let settings = settingsByView[viewName] ?? workingSettings;
  return {
    readSettings: async () => settings,
    saveSettings: async ({ key, ...changes }) => {
      settings = {
        ...settings,
        ...changes,
        isKeySet: key === undefined ? settings.isKeySet : key !== null,
        problem: null,
      };
      return settings;
    },
    sendTestRequest: async () => {
      const failure = testFailures[viewName];
      if (failure !== undefined) {
        throw new AuthRequestError({
          code: "assistant_failed",
          message: failure.message,
          status: 502,
          details: failure,
        });
      }
      return settings.model;
    },
    onForbidden: () => {},
  };
}
