// The state of a person's own AI key in their settings (AI-13.1): what is saved, the form over it,
// saving, deleting and the test request. The requests come in as functions, so the page on the server
// and the design preview share it. The key itself is only ever sent, never answered (AI-13.2).
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";
import { ownAiKeyMessages as labels } from "#lib/i18n/own-ai-key-messages.ts";
import type { AssistantFailure } from "#lib/server-api/assistant-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { testFailureLines, type TestRequestResult } from "./test-failure-lines.ts";

/** A provider of the list. A person chooses one by its id and never gives an address (D37). */
export type KeyProvider = {
  id: string;
  name: string;
  host: string;
  /** Whether the key and the questions are encrypted on their way there. */
  isEncrypted: boolean;
};

/**
 * Why a saved key is not used:
 * - `own_keys_off`: the admin turned people's own keys off, and nothing can be saved.
 * - `address_gone`: the admin took its provider off the list.
 * - `key_required`: it does not decrypt any more, as after another address of its provider.
 */
export type RestReason = "own_keys_off" | "address_gone" | "key_required";

export type OwnKeySettings = {
  providers: KeyProvider[];
  /** The id of the chosen one, which the list may not have any more; null without a key. */
  provider: string | null;
  model: string;
  isKeySet: boolean;
  /** Whether questions go to the admin's provider although a key is set. */
  usesInstance: boolean;
  /** The admin's provider; null when there is none to use. */
  instanceProvider: { host: string; model: string } | null;
  restReason: RestReason | null;
  /** The last question or test that failed with this key, which the admin does not see (AI-13.8). */
  lastFailure: AssistantFailure | null;
};

export type OwnKeySave = {
  provider: string;
  model: string;
  usesInstance: boolean;
  /** Left out to keep the saved one. */
  key?: string;
};

export type OwnKeyField = "provider" | "model" | "key";

/** What the section asks for. */
export type OwnKeyPorts = {
  readSettings(): Promise<OwnKeySettings>;
  saveSettings(save: OwnKeySave): Promise<OwnKeySettings>;
  /** Deletes the key with its provider and model. */
  deleteKey(): Promise<void>;
  /** Answers the model that passed. */
  sendTestRequest(): Promise<string>;
};

type OwnKeyForm = { provider: string; model: string; key: string; usesInstance: boolean };

export class OwnKeyState {
  loadState = $state<"loading" | "ready" | "failed">("loading");
  saved = $state.raw<OwnKeySettings | null>(null);
  form = $state<OwnKeyForm>({ provider: "", model: "", key: "", usesInstance: false });
  /** Whether the person chose Replace, so that a new key can be typed. */
  isReplacingKey = $state(false);
  fieldErrors = $state.raw<Partial<Record<OwnKeyField, string>>>({});
  /** Why a save failed, when that is about no one field. */
  formProblem = $state<string | null>(null);
  /** What was just done: a save or a deletion. */
  notice = $state("");
  busyWith = $state<"saving" | "deleting" | "testing" | null>(null);
  testResult = $state.raw<TestRequestResult | null>(null);

  /** Whether there is nothing to do here: no key can be used, and there was none to delete. */
  hasNothingToShow = $state(false);

  readonly isTurnedOff = $derived(this.saved?.restReason === "own_keys_off");
  readonly #isOtherProvider = $derived(
    this.saved?.isKeySet === true && this.form.provider !== this.#savedProvider,
  );
  /** Whether nothing can be saved without a key: there is none that could be used with the form. */
  readonly isKeyNeeded = $derived(
    this.saved?.isKeySet !== true ||
      this.saved.restReason === "address_gone" ||
      this.saved.restReason === "key_required" ||
      this.#isOtherProvider,
  );
  readonly isKeyFieldShown = $derived(this.isKeyNeeded || this.isReplacingKey);
  readonly hasChanges = $derived(
    this.saved !== null &&
      (this.form.provider !== this.#savedProvider ||
        this.form.model.trim() !== this.saved.model ||
        this.form.usesInstance !== this.saved.usesInstance ||
        this.form.key !== ""),
  );
  /** Whether the key would travel unencrypted to the provider that is chosen in the form. */
  readonly isUnencrypted = $derived(
    this.saved?.providers.find(({ id }) => id === this.form.provider)?.isEncrypted === false,
  );
  /** What the hint of the key says. */
  readonly keyHint = $derived(
    this.#isOtherProvider && this.form.provider !== ""
      ? labels.keyForOtherProvider
      : labels.keyHint,
  );
  /** Why no test request can be sent now; null when one can. */
  readonly testObstacle = $derived.by(() => {
    if (this.saved?.isKeySet !== true || this.saved.restReason !== null) {
      return labels.testNeedsKey;
    }
    return this.hasChanges ? assistantSettingsMessages.testNeedsSave : null;
  });

  readonly #ports: OwnKeyPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: OwnKeyPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** The saved provider, empty when it cannot be chosen any more. */
  get #savedProvider(): string {
    const { providers, provider } = this.saved ?? { providers: [], provider: null };
    return providers.some(({ id }) => id === provider) ? (provider ?? "") : "";
  }

  async load(): Promise<void> {
    this.loadState = "loading";
    try {
      const settings = await this.#ports.readSettings();
      this.#show(settings);
      this.hasNothingToShow = settings.restReason === "own_keys_off" && !settings.isKeySet;
      this.loadState = "ready";
    } catch {
      this.loadState = "failed";
    }
  }

  edited(): void {
    this.notice = "";
  }

  keepSavedKey(): void {
    this.isReplacingKey = false;
    this.form.key = "";
    this.fieldErrors = {};
  }

  async save(): Promise<void> {
    if (this.busyWith !== null || this.isTurnedOff || !this.hasChanges) {
      return;
    }
    this.#forgetOutcomes();
    this.fieldErrors = this.#errorsBeforeSending();
    if (Object.keys(this.fieldErrors).length > 0) {
      return;
    }
    const { provider, model, usesInstance, key } = this.form;
    this.busyWith = "saving";
    try {
      const saved = await this.#ports.saveSettings({
        provider,
        model: model.trim(),
        usesInstance,
        ...(key === "" ? {} : { key }),
      });
      this.#show(saved);
      this.notice = saved.usesInstance ? labels.savedForLater : labels.saved;
    } catch (error) {
      this.#showSaveProblem(error);
    } finally {
      this.busyWith = null;
    }
  }

  /** Answers why the key is still there; null once it is deleted. */
  async deleteKey(): Promise<string | null> {
    if (this.busyWith !== null) {
      return null;
    }
    this.#forgetOutcomes();
    this.busyWith = "deleting";
    try {
      await this.#ports.deleteKey();
    } catch (error) {
      return problemMessageOf(error, this.#unexpectedAnswer);
    } finally {
      this.busyWith = null;
    }
    if (this.saved !== null) {
      const { restReason } = this.saved;
      this.#show({
        ...this.saved,
        provider: null,
        model: "",
        isKeySet: false,
        usesInstance: false,
        restReason: restReason === "own_keys_off" ? restReason : null,
        lastFailure: null,
      });
    }
    this.notice = labels.deleted;
    return null;
  }

  async sendTest(): Promise<void> {
    if (this.busyWith !== null || this.testObstacle !== null) {
      return;
    }
    this.busyWith = "testing";
    this.testResult = null;
    try {
      this.testResult = { kind: "passed", model: await this.#ports.sendTestRequest() };
    } catch (error) {
      this.testResult = {
        kind: "failed",
        lines: testFailureLines(error, this.#unexpectedAnswer, labels.failedTest),
      };
    } finally {
      this.busyWith = null;
    }
  }

  #show(settings: OwnKeySettings): void {
    this.saved = settings;
    this.isReplacingKey = false;
    this.fieldErrors = {};
    this.form = {
      provider: this.#savedProvider,
      model: settings.model,
      key: "",
      usesInstance: settings.usesInstance,
    };
  }

  #forgetOutcomes(): void {
    this.notice = "";
    this.formProblem = null;
    this.testResult = null;
  }

  #errorsBeforeSending(): Partial<Record<OwnKeyField, string>> {
    const errors: Partial<Record<OwnKeyField, string>> = {};
    if (this.form.provider === "") {
      errors.provider = labels.providerRequired;
    }
    if (this.form.model.trim() === "") {
      errors.model = labels.modelRequired;
    }
    if (this.isKeyNeeded && this.form.key === "") {
      errors.key = labels.keyRequired;
    }
    return errors;
  }

  #showSaveProblem(error: unknown): void {
    const answered = error instanceof AuthRequestError ? error.fields : {};
    const fieldErrors: Partial<Record<OwnKeyField, string>> = {};
    for (const field of ["provider", "model", "key"] as const) {
      const fieldError = answered[field];
      if (fieldError !== undefined) {
        fieldErrors[field] = fieldError.message;
      }
    }
    if (fieldErrors.key !== undefined) {
      this.isReplacingKey = true;
    }
    this.fieldErrors = fieldErrors;
    if (Object.keys(fieldErrors).length === 0) {
      this.formProblem = problemMessageOf(error, this.#unexpectedAnswer);
    }
  }
}
