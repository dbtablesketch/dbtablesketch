// The state of the Single sign-on section (TM-08.1, TM-08.8): the saved settings, the form over them,
// what a save would do beyond its fields, and the question before passwords are turned off. The requests
// come in as functions, so the page on the server and the design preview share it.
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import {
  singleSignOnFields,
  singleSignOnFieldWireKeys,
  type SingleSignOnChanges,
  type SingleSignOnField,
  type SingleSignOnSettings,
} from "#lib/server-api/single-sign-on-client.ts";

/** What the section asks for and tells. */
export type SingleSignOnSettingsPorts = {
  readSettings(): Promise<SingleSignOnSettings>;
  saveSettings(changes: SingleSignOnChanges): Promise<SingleSignOnSettings>;
  /** The person is not an admin any more. */
  onForbidden(): void;
};

/** The fields as they are typed. The client secret is empty unless a new one is typed. */
export type SingleSignOnForm = {
  issuer: string;
  clientId: string;
  clientSecret: string;
  buttonName: string;
  createsAccounts: boolean;
  requiredClaim: string;
  requiredClaimValue: string;
  groupsClaim: string;
  sessionHours: string;
  isPasswordSignInOn: boolean;
};

const emptyForm: SingleSignOnForm = {
  issuer: "",
  clientId: "",
  clientSecret: "",
  buttonName: "",
  createsAccounts: false,
  requiredClaim: "",
  requiredClaimValue: "",
  groupsClaim: "",
  sessionHours: "",
  isPasswordSignInOn: true,
};

const textFields = [
  "issuer",
  "clientId",
  "buttonName",
  "requiredClaim",
  "requiredClaimValue",
  "groupsClaim",
] as const;

type FieldErrors = Partial<Record<SingleSignOnField, string>>;

export class SingleSignOnSettingsState {
  loadState = $state<"loading" | "ready" | "failed">("loading");
  /** The settings as the server last answered them. */
  saved = $state.raw<SingleSignOnSettings | null>(null);
  form = $state<SingleSignOnForm>({ ...emptyForm });
  fieldErrors = $state.raw<FieldErrors>({});
  /** Why a save failed, when that is about no one field. */
  formProblem = $state<string | null>(null);
  isSaving = $state(false);
  isSavedNoticeShown = $state(false);
  /** Whether the question before passwords are turned off is open (TM-08.8). */
  isAskingAboutPasswords = $state(false);

  /** Only the fields that differ from the saved ones, which is what a save sends. */
  readonly changes = $derived.by(() => this.#changedFields());
  readonly hasChanges = $derived(Object.keys(this.changes).length > 0);
  readonly #hasSavedProvider = $derived(this.saved !== null && this.saved.issuer !== "");
  readonly #keepsProvider = $derived(this.form.issuer.trim() !== "");
  readonly #turnsPasswordsOff = $derived(this.changes.isPasswordSignInOn === false);

  /** Whether the saved client secret cannot be used with what the form says (SV-11.2's rule). */
  readonly isClientSecretNeededAgain = $derived.by(() => {
    if (this.saved === null || !this.#keepsProvider) {
      return false;
    }
    const isOtherClient = this.changes.issuer !== undefined || this.changes.clientId !== undefined;
    return (
      (this.saved.isClientSecretSet && isOtherClient) ||
      this.saved.problem === "client_secret_required"
    );
  });

  /** Why passwords cannot be turned off now; null when they can, or are off. */
  readonly passwordsOffObstacle = $derived.by(() => {
    if (this.saved === null || !this.saved.isPasswordSignInOn) {
      return null;
    }
    if (!this.#hasSavedProvider) {
      return singleSignOnMessages.passwordSignInNeedsProvider;
    }
    // The number of people who have not connected is about the saved issuer.
    return this.changes.issuer === undefined
      ? null
      : singleSignOnMessages.passwordSignInNeedsSavedProvider;
  });

  /** What a save would do that the fields do not say. */
  readonly warnings = $derived.by(() => {
    const { saved, form } = this;
    const warnings: string[] = [];
    if (saved === null || !this.#hasSavedProvider) {
      return warnings;
    }
    const filledTeams = saved.groupsClaim !== "";
    if (filledTeams && (!this.#keepsProvider || form.groupsClaim.trim() === "")) {
      warnings.push(singleSignOnMessages.membersStay);
    }
    const isOtherProvider = this.#keepsProvider && this.changes.issuer !== undefined;
    if (isOtherProvider && !saved.isPasswordSignInOn && !form.isPasswordSignInOn) {
      warnings.push(singleSignOnMessages.nobodyConnected);
    }
    return warnings;
  });

  /** The provider's name as the form has it, for the question about passwords. */
  readonly providerName = $derived(
    this.form.buttonName.trim() || singleSignOnMessages.usualProviderName,
  );

  readonly #ports: SingleSignOnSettingsPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: SingleSignOnSettingsPorts, unexpectedAnswer: string) {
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

  isSetByEnvironment(field: SingleSignOnField): boolean {
    return this.saved?.fieldsSetByEnvironment.includes(field) ?? false;
  }

  edited(): void {
    this.isSavedNoticeShown = false;
  }

  /** Saves the changes; turning passwords off asks first, and `confirmPasswordsOff` then saves. */
  async save(): Promise<void> {
    if (this.isSaving || !this.hasChanges || !this.#checkBeforeSending()) {
      return;
    }
    if (this.#turnsPasswordsOff) {
      this.isAskingAboutPasswords = true;
      return;
    }
    await this.#send();
  }

  async confirmPasswordsOff(): Promise<void> {
    if (this.isSaving || !this.isAskingAboutPasswords) {
      return;
    }
    await this.#send();
    this.isAskingAboutPasswords = false;
  }

  /** Closes the question; the form keeps what was typed and chosen. */
  closeQuestion(): void {
    if (!this.isSaving) {
      this.isAskingAboutPasswords = false;
    }
  }

  async #send(): Promise<void> {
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

  #show(settings: SingleSignOnSettings): void {
    this.saved = settings;
    this.form = {
      issuer: settings.issuer,
      clientId: settings.clientId,
      clientSecret: "",
      buttonName: settings.buttonName,
      createsAccounts: settings.createsAccounts,
      requiredClaim: settings.requiredClaim,
      requiredClaimValue: settings.requiredClaimValue,
      groupsClaim: settings.groupsClaim,
      sessionHours: String(settings.sessionHours),
      isPasswordSignInOn: settings.isPasswordSignInOn,
    };
  }

  #changedFields(): SingleSignOnChanges {
    const { saved, form } = this;
    const changes: SingleSignOnChanges = {};
    if (saved === null) {
      return changes;
    }
    for (const field of textFields) {
      const text = form[field].trim();
      if (text !== saved[field]) {
        changes[field] = text;
      }
    }
    if (form.clientSecret !== "") {
      changes.clientSecret = form.clientSecret;
    }
    for (const field of ["createsAccounts", "isPasswordSignInOn"] as const) {
      if (form[field] !== saved[field]) {
        changes[field] = form[field];
      }
    }
    const sessionHoursText = form.sessionHours.trim();
    if (sessionHoursText !== String(saved.sessionHours)) {
      changes.sessionHours = sessionHoursOf(sessionHoursText);
    }
    return changes;
  }

  /** What the page can say itself, shown under its field; whether the changes can be sent. */
  #checkBeforeSending(): boolean {
    this.isSavedNoticeShown = false;
    this.formProblem = null;
    const errors: FieldErrors = {};
    // JSON has no NaN.
    if (Number.isNaN(this.changes.sessionHours)) {
      errors.sessionHours = singleSignOnMessages.sessionHoursInvalid;
    }
    // Asked for here only when one was saved: a provider without any is the server's to refuse.
    if (
      this.isClientSecretNeededAgain &&
      this.form.clientSecret === "" &&
      !this.isSetByEnvironment("clientSecret")
    ) {
      errors.clientSecret = singleSignOnMessages.clientSecretAgain;
    }
    if (this.#turnsPasswordsOff && this.passwordsOffObstacle !== null) {
      errors.isPasswordSignInOn = this.passwordsOffObstacle;
    }
    this.fieldErrors = errors;
    return Object.keys(errors).length === 0;
  }

  #showSaveProblem(error: unknown): void {
    const errorsByWireKey = error instanceof AuthRequestError ? error.fields : {};
    const fieldErrors: FieldErrors = {};
    for (const field of singleSignOnFields) {
      const fieldError = errorsByWireKey[singleSignOnFieldWireKeys[field]];
      if (fieldError !== undefined) {
        fieldErrors[field] = fieldError.message;
      }
    }
    this.fieldErrors = fieldErrors;
    if (Object.keys(fieldErrors).length === 0) {
      this.formProblem = problemMessageOf(error, this.#unexpectedAnswer);
    }
  }

  #leaveWhenForbidden(error: unknown): boolean {
    if (!isRefusal(error, "forbidden")) {
      return false;
    }
    this.#ports.onForbidden();
    return true;
  }
}

/** The typed hours, NaN for a text that is no such number. */
function sessionHoursOf(text: string): number {
  const hours = /^\d{1,3}$/.test(text) ? Number(text) : Number.NaN;
  return hours >= 1 && hours <= 720 ? hours : Number.NaN;
}
