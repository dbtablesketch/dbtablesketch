// The state of the Email section (SV-11): the saved settings, the form over them, saving and the
// test mail. The requests come in as functions, so the page on the server and the design preview
// share it.
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { emailMessages } from "#lib/i18n/email-messages.ts";
import {
  emailFieldWireKeys,
  type EmailField,
  type EmailSettings,
  type EmailSettingsChanges,
  type SmtpSecurity,
} from "#lib/server-api/email-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

/** What the section asks for and tells. */
export type EmailSettingsPorts = {
  readSettings(): Promise<EmailSettings>;
  saveSettings(changes: EmailSettingsChanges): Promise<EmailSettings>;
  /** Answers the address the test mail went to. */
  sendTestMail(): Promise<string>;
  /** The person is not the admin any more. */
  onForbidden(): void;
};

/** The fields as they are typed. The password is empty unless a new one is typed. */
export type EmailForm = {
  isEnabled: boolean;
  host: string;
  port: string;
  security: SmtpSecurity;
  username: string;
  password: string;
  senderAddress: string;
  senderName: string;
};

export type TestMailResult =
  { kind: "sent"; recipient: string } | { kind: "failed"; lines: string[] };

const usualPorts: Record<SmtpSecurity, string> = { starttls: "587", tls: "465", none: "25" };

const emptyForm: EmailForm = {
  isEnabled: false,
  host: "",
  port: "",
  security: "starttls",
  username: "",
  password: "",
  senderAddress: "",
  senderName: "",
};

export class EmailSettingsState {
  loadState = $state<"loading" | "ready" | "failed">("loading");
  /** The settings as the server last answered them. */
  saved = $state.raw<EmailSettings | null>(null);
  form = $state<EmailForm>({ ...emptyForm });
  fieldErrors = $state.raw<Partial<Record<EmailField, string>>>({});
  /** Why a save failed, when that is about no one field. */
  formProblem = $state<string | null>(null);
  isSaving = $state(false);
  isSavedNoticeShown = $state(false);
  isSendingTest = $state(false);
  testResult = $state.raw<TestMailResult | null>(null);

  /** Only the fields that differ from the saved ones, which is what a save sends. */
  readonly changes = $derived.by(() => this.#changedFields());
  readonly hasChanges = $derived(Object.keys(this.changes).length > 0);
  /** Whether the saved password cannot be used with what the form says (SV-11.2, SV-11.3). */
  readonly isPasswordNeededAgain = $derived.by(() => {
    if (this.saved === null || this.form.username.trim() === "") {
      return false;
    }
    const { host, port, security } = this.changes;
    const isOtherServer = host !== undefined || port !== undefined || security !== undefined;
    return (
      (this.saved.isPasswordSet && isOtherServer) || this.saved.problem === "password_required"
    );
  });
  /** Without a public URL email can only be turned off. */
  readonly canBeEnabled = $derived(
    this.saved !== null && (this.saved.isPublicUrlSet || this.saved.isEnabled),
  );
  /** Why no test mail can be sent now; null when one can. */
  readonly testObstacle = $derived.by(() => {
    if (this.hasChanges) {
      return emailMessages.testNeedsSave;
    }
    if (!this.saved?.isEnabled) {
      return emailMessages.testNeedsEmail;
    }
    return this.saved.problem === null ? null : emailMessages.testNeedsWorkingSettings;
  });

  readonly #ports: EmailSettingsPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: EmailSettingsPorts, unexpectedAnswer: string) {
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

  isSetByEnvironment(field: EmailField): boolean {
    return this.saved?.fieldsSetByEnvironment.includes(field) ?? false;
  }

  /** Changes the security, and the port with it while it is the usual one. */
  chooseSecurity(security: SmtpSecurity): void {
    const hasUsualPort = this.form.port.trim() === usualPorts[this.form.security];
    if (hasUsualPort && !this.isSetByEnvironment("port")) {
      this.form.port = usualPorts[security];
    }
    this.form.security = security;
    this.edited();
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
      this.testResult = { kind: "sent", recipient: await this.#ports.sendTestMail() };
    } catch (error) {
      if (!this.#leaveWhenForbidden(error)) {
        this.testResult = { kind: "failed", lines: this.#testFailureLines(error) };
      }
    } finally {
      this.isSendingTest = false;
    }
  }

  #show(settings: EmailSettings): void {
    this.saved = settings;
    this.form = {
      isEnabled: settings.isEnabled,
      host: settings.host,
      port: String(settings.port),
      security: settings.security,
      username: settings.username,
      password: "",
      senderAddress: settings.senderAddress,
      senderName: settings.senderName,
    };
  }

  #changedFields(): EmailSettingsChanges {
    const { saved, form } = this;
    const changes: EmailSettingsChanges = {};
    if (saved === null) {
      return changes;
    }
    if (form.isEnabled !== saved.isEnabled) {
      changes.isEnabled = form.isEnabled;
    }
    if (form.security !== saved.security) {
      changes.security = form.security;
    }
    for (const field of ["host", "username", "senderAddress", "senderName"] as const) {
      const text = form[field].trim();
      if (text !== saved[field]) {
        changes[field] = text;
      }
    }
    const portText = form.port.trim();
    if (portText !== String(saved.port)) {
      changes.port = portText === "" ? null : portOf(portText);
    }
    if (form.password !== "") {
      changes.password = form.password;
    }
    return changes;
  }

  /** What the page can say itself: JSON has no NaN, and a needed password is asked for here. */
  #errorsBeforeSending(): Partial<Record<EmailField, string>> {
    const errors: Partial<Record<EmailField, string>> = {};
    if (Number.isNaN(this.changes.port)) {
      errors.port = emailMessages.portInvalid;
    }
    // Signing in without security is refused whatever the password, which the server says. A
    // password that only another instance key made unusable does not keep email from turning off.
    const isAskedFor = this.saved?.isPasswordSet || this.form.isEnabled;
    if (
      this.isPasswordNeededAgain &&
      isAskedFor &&
      this.form.password === "" &&
      this.form.security !== "none"
    ) {
      errors.password = emailMessages.passwordAgain;
    }
    return errors;
  }

  #showSaveProblem(error: unknown): void {
    const errorsByWireKey = error instanceof AuthRequestError ? { ...error.fields } : {};
    const fieldErrors: Partial<Record<EmailField, string>> = {};
    for (const field of Object.keys(emailFieldWireKeys) as EmailField[]) {
      const fieldError = errorsByWireKey[emailFieldWireKeys[field]];
      if (fieldError !== undefined) {
        fieldErrors[field] = fieldError.message;
      }
    }
    this.fieldErrors = fieldErrors;
    if (Object.keys(fieldErrors).length === 0) {
      this.formProblem = problemMessageOf(error, this.#unexpectedAnswer);
    }
  }

  /** The step that failed, what is wrong and the mail server's own words, where there are any. */
  #testFailureLines(error: unknown): string[] {
    const lines = [problemMessageOf(error, this.#unexpectedAnswer)];
    if (error instanceof AuthRequestError && error.code === "email_failed") {
      const { step, reply } = error.details;
      const stepLine = typeof step === "string" ? emailMessages.failedSteps[step] : undefined;
      if (stepLine !== undefined) {
        lines.unshift(stepLine);
      }
      if (typeof reply === "string") {
        lines.push(emailMessages.mailServerReply(reply));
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

/** The typed port, NaN for a text that is none. */
function portOf(text: string): number {
  const port = /^\d{1,5}$/.test(text) ? Number(text) : Number.NaN;
  return port >= 1 && port <= 65_535 ? port : Number.NaN;
}
