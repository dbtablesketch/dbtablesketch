// The state of the Assistant section (AI-01, AI-11.1): the saved settings, the form over them, saving
// and the test request. The requests come in as functions, so the page on the server and the design
// preview share it.
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
import {
  assistantFieldWireKeys,
  type AssistantField,
  type AssistantSettings,
  type AssistantSettingsChanges,
  type ProviderKind,
} from "#lib/server-api/assistant-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

/** What the section asks for and tells. */
export type AssistantSettingsPorts = {
  readSettings(): Promise<AssistantSettings>;
  saveSettings(changes: AssistantSettingsChanges): Promise<AssistantSettings>;
  /** Answers the model that passed. */
  sendTestRequest(): Promise<string>;
  /** The person is not the admin any more. */
  onForbidden(): void;
};

/** The fields as they are typed. The key is empty unless a new one is typed. */
export type AssistantForm = {
  isEnabled: boolean;
  kind: ProviderKind;
  address: string;
  model: string;
  key: string;
  isKeyForgotten: boolean;
  maxAnswerTokens: string;
  reasoningEffort: string;
  messagesPerDay: string;
};

export type TestRequestResult =
  { kind: "passed"; model: string } | { kind: "failed"; lines: string[] };

const emptyForm: AssistantForm = {
  isEnabled: false,
  kind: "openai_compatible",
  address: "",
  model: "",
  key: "",
  isKeyForgotten: false,
  maxAnswerTokens: "",
  reasoningEffort: "",
  messagesPerDay: "",
};

export class AssistantSettingsState {
  loadState = $state<"loading" | "ready" | "failed">("loading");
  /** The settings as the server last answered them. */
  saved = $state.raw<AssistantSettings | null>(null);
  form = $state<AssistantForm>({ ...emptyForm });
  fieldErrors = $state.raw<Partial<Record<AssistantField, string>>>({});
  /** Why a save failed, when that is about no one field. */
  formProblem = $state<string | null>(null);
  isSaving = $state(false);
  isSavedNoticeShown = $state(false);
  isSendingTest = $state(false);
  testResult = $state.raw<TestRequestResult | null>(null);

  /** Only the fields that differ from the saved ones, which is what a save sends. */
  readonly changes = $derived.by(() => this.#changedFields());
  readonly hasChanges = $derived(Object.keys(this.changes).length > 0);
  /** Whether the saved key cannot be used with what the form says (AI-01.2). */
  readonly isKeyNeededAgain = $derived.by(() => {
    if (this.saved === null || this.form.isKeyForgotten) {
      return false;
    }
    const isOtherProvider = this.changes.kind !== undefined || this.changes.address !== undefined;
    return (this.saved.isKeySet && isOtherProvider) || this.saved.problem === "key_required";
  });
  /** Whether a key would travel unencrypted (AI-11.2). */
  readonly isKeyUnencrypted = $derived.by(() => {
    const hasKey =
      this.form.key !== "" || (this.saved?.isKeySet === true && !this.form.isKeyForgotten);
    return hasKey && /^http:/i.test(this.form.address.trim());
  });
  /** Why no test request can be sent now; null when one can. The assistant may be off. */
  readonly testObstacle = $derived.by(() => {
    if (this.hasChanges) {
      return labels.testNeedsSave;
    }
    if (!this.saved?.address || !this.saved.model) {
      return labels.testNeedsProvider;
    }
    return this.saved.problem === "key_required" ? labels.testNeedsKey : null;
  });

  readonly #ports: AssistantSettingsPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: AssistantSettingsPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  async load(): Promise<void> {
    this.loadState = "loading";
    try {
      this.#show(await this.#ports.readSettings());
      this.loadState = "ready";
    } catch (error) {
      if (!this.#leaveWhenForbidden(error)) {
        this.loadState = "failed";
      }
    }
  }

  isSetByEnvironment(field: AssistantField): boolean {
    return this.saved?.fieldsSetByEnvironment.includes(field) ?? false;
  }

  edited(): void {
    this.isSavedNoticeShown = false;
  }

  async save(): Promise<void> {
    if (this.isSaving || this.isSendingTest || !this.hasChanges) {
      return;
    }
    this.isSavedNoticeShown = false;
    this.formProblem = null;
    this.testResult = null;
    this.fieldErrors = this.#errorsBeforeSending();
    if (Object.keys(this.fieldErrors).length > 0) {
      return;
    }
    this.isSaving = true;
    try {
      this.#show(await this.#ports.saveSettings(this.changes));
      this.isSavedNoticeShown = true;
    } catch (error) {
      if (!this.#leaveWhenForbidden(error)) {
        this.#showSaveProblem(error);
      }
    } finally {
      this.isSaving = false;
    }
  }

  async sendTest(): Promise<void> {
    if (this.isSendingTest || this.isSaving || this.testObstacle !== null) {
      return;
    }
    this.isSendingTest = true;
    this.testResult = null;
    try {
      this.testResult = { kind: "passed", model: await this.#ports.sendTestRequest() };
    } catch (error) {
      if (!this.#leaveWhenForbidden(error)) {
        this.testResult = { kind: "failed", lines: this.#testFailureLines(error) };
      }
    } finally {
      this.isSendingTest = false;
    }
  }

  #show(settings: AssistantSettings): void {
    this.saved = settings;
    this.form = {
      isEnabled: settings.isEnabled,
      kind: settings.kind,
      address: settings.address,
      model: settings.model,
      key: "",
      isKeyForgotten: false,
      maxAnswerTokens: String(settings.maxAnswerTokens),
      reasoningEffort: settings.reasoningEffort,
      messagesPerDay: String(settings.messagesPerDay ?? ""),
    };
  }

  #changedFields(): AssistantSettingsChanges {
    const { saved, form } = this;
    const changes: AssistantSettingsChanges = {};
    if (saved === null) {
      return changes;
    }
    if (form.isEnabled !== saved.isEnabled) {
      changes.isEnabled = form.isEnabled;
    }
    if (form.kind !== saved.kind) {
      changes.kind = form.kind;
    }
    for (const field of ["address", "model", "reasoningEffort"] as const) {
      const text = form[field].trim();
      if (text !== saved[field]) {
        changes[field] = text;
      }
    }
    if (form.maxAnswerTokens.trim() !== String(saved.maxAnswerTokens)) {
      changes.maxAnswerTokens = wholeNumberOf(form.maxAnswerTokens, 1000, 128_000);
    }
    if (form.messagesPerDay.trim() !== String(saved.messagesPerDay ?? "")) {
      changes.messagesPerDay =
        form.messagesPerDay.trim() === "" ? null : wholeNumberOf(form.messagesPerDay, 1, 10_000);
    }
    if (form.key !== "") {
      changes.key = form.key;
    } else if (form.isKeyForgotten) {
      changes.key = null;
    }
    return changes;
  }

  /** What the page can say itself: JSON has no NaN, and a needed key is asked for here. */
  #errorsBeforeSending(): Partial<Record<AssistantField, string>> {
    const errors: Partial<Record<AssistantField, string>> = {};
    if (Number.isNaN(this.changes.maxAnswerTokens)) {
      errors.maxAnswerTokens = labels.maxAnswerTokensInvalid;
    }
    if (Number.isNaN(this.changes.messagesPerDay)) {
      errors.messagesPerDay = labels.messagesPerDayInvalid;
    }
    // A key that only another instance key made unusable does not keep the assistant from turning off.
    const isAskedFor = this.saved?.isKeySet || this.form.isEnabled;
    if (this.isKeyNeededAgain && isAskedFor && this.form.key === "") {
      errors.key = labels.keyAgain;
    }
    return errors;
  }

  #showSaveProblem(error: unknown): void {
    const errorsByWireKey = error instanceof AuthRequestError ? error.fields : {};
    const fieldErrors: Partial<Record<AssistantField, string>> = {};
    for (const field of Object.keys(assistantFieldWireKeys) as AssistantField[]) {
      const fieldError = errorsByWireKey[assistantFieldWireKeys[field]];
      if (fieldError !== undefined) {
        fieldErrors[field] = fieldError.message;
      }
    }
    this.fieldErrors = fieldErrors;
    if (Object.keys(fieldErrors).length === 0) {
      this.formProblem = problemMessageOf(error, this.#unexpectedAnswer);
    }
  }

  /** The step that failed, what the admin can do, and the provider's status and code. */
  #testFailureLines(error: unknown): string[] {
    const lines = [problemMessageOf(error, this.#unexpectedAnswer)];
    if (error instanceof AuthRequestError && error.code === "assistant_failed") {
      const { step, status, provider_code: code } = error.details;
      const stepLine = typeof step === "string" ? labels.failedSteps[step] : undefined;
      if (stepLine !== undefined) {
        lines.unshift(stepLine);
      }
      if (typeof status === "number") {
        lines.push(
          typeof code === "string"
            ? labels.providerStatusAndCode(status, code)
            : labels.providerStatus(status),
        );
      } else if (typeof code === "string") {
        lines.push(labels.providerCode(code));
      }
    }
    return lines;
  }

  #leaveWhenForbidden(error: unknown): boolean {
    if (!isRefusal(error, "forbidden")) {
      return false;
    }
    this.#ports.onForbidden();
    return true;
  }
}

/** The typed number, NaN for a text that is none or lies outside the two. */
function wholeNumberOf(text: string, least: number, most: number): number {
  const digits = text.trim();
  const number = /^\d{1,6}$/.test(digits) ? Number(digits) : Number.NaN;
  return number >= least && number <= most ? number : Number.NaN;
}
