// The sample answers of the design preview's section for a person's own AI key (AI-13), kept in the page:
// nothing is asked of a server or a provider, no key is kept, and nothing outlives a reload.
import type {
  OwnKeyPorts,
  OwnKeySettings,
} from "#lib/features/assistant-settings/own-key-state.svelte.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { previewTestFailures } from "./preview-assistant-settings.ts";

const settingsWithKey: OwnKeySettings = {
  providers: [
    { id: "openai", name: "OpenAI", host: "api.openai.com", isEncrypted: true },
    { id: "anthropic", name: "Anthropic", host: "api.anthropic.com", isEncrypted: true },
    { id: "company-models", name: "Company models", host: "models.example.com", isEncrypted: true },
  ],
  provider: "anthropic",
  model: "claude-sonnet-5-6",
  isKeySet: true,
  usesInstance: false,
  instanceProvider: null,
  restReason: null,
  lastFailure: null,
};

const settingsWithoutKey: OwnKeySettings = {
  ...settingsWithKey,
  provider: null,
  model: "",
  isKeySet: false,
};

const instanceProvider = { host: "api.example.com", model: "example-model" };

/** The settings each state starts with; those not here start with a key that works. */
const settingsByView: Record<string, OwnKeySettings> = {
  none: settingsWithoutKey,
  "with-server": { ...settingsWithKey, instanceProvider },
  "uses-server": { ...settingsWithKey, instanceProvider, usesInstance: true },
  "turned-off": { ...settingsWithKey, restReason: "own_keys_off" },
  "address-gone": {
    ...settingsWithKey,
    providers: settingsWithKey.providers.slice(0, 2),
    provider: "company-models",
    model: "example-model",
    restReason: "address_gone",
  },
  "not-encrypted": {
    ...settingsWithKey,
    providers: settingsWithKey.providers.map((provider) =>
      provider.id === "company-models" ? { ...provider, isEncrypted: false } : provider,
    ),
    provider: "company-models",
    model: "example-model",
  },
  "uses-missing-server": { ...settingsWithKey, usesInstance: true },
  "key-again": { ...settingsWithKey, restReason: "key_required" },
  "last-failure": {
    ...settingsWithKey,
    lastFailure: { at: "2026-12-30T09:30:00Z", status: 401, code: "assistant_key_refused" },
  },
};

/** The requests of the section on the sample key. */
export function previewOwnKeyPorts(viewName: string): OwnKeyPorts {
  let settings = settingsByView[viewName] ?? settingsWithKey;
  return {
    readSettings: async () => settings,
    saveSettings: async ({ provider, model, usesInstance }) => {
      settings = {
        ...settings,
        provider,
        model,
        usesInstance,
        isKeySet: true,
        restReason: null,
        lastFailure: null,
      };
      return settings;
    },
    deleteKey: async () => {
      settings = { ...settingsWithoutKey, providers: settings.providers };
    },
    sendTestRequest: async () => {
      const failure = previewTestFailures[viewName];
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
  };
}
