// Asking for a link to set a new password (AC-05.1, AC-05.2): whether the instance sends email, the
// form, and one answer that is the same for every address.
import { messages } from "#lib/i18n/en.ts";
import type { PublicInstance } from "#lib/server-api/auth-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

/** The requests of the page, which the design preview answers itself. */
export type ForgotPasswordPorts = {
  readPublicInstance: () => Promise<Pick<PublicInstance, "isEmailOn">>;
  requestLink: (email: string) => Promise<void>;
};

export class ForgotPasswordState {
  /** `off` while the instance sends no email. */
  step = $state<"loading" | "form" | "sent" | "off">("loading");
  email = $state("");
  isSubmitting = $state(false);
  emailError = $state<string | null>(null);
  formProblem = $state<string[] | null>(null);

  readonly #ports: ForgotPasswordPorts;

  constructor(ports: ForgotPasswordPorts) {
    this.#ports = ports;
  }

  /** Without an answer the form shows: asking for the link then says what is wrong. */
  async load(): Promise<void> {
    const isEmailOn = await this.#ports.readPublicInstance().then(
      (publicInstance) => publicInstance.isEmailOn,
      () => true,
    );
    this.step = isEmailOn ? "form" : "off";
  }

  async submit(): Promise<void> {
    if (this.isSubmitting) {
      return;
    }
    this.isSubmitting = true;
    this.emailError = null;
    this.formProblem = null;
    try {
      await this.#ports.requestLink(this.email.trim());
      this.step = "sent";
    } catch (error) {
      this.#showProblem(error);
    } finally {
      this.isSubmitting = false;
    }
  }

  /** Back to the form, with the address still in it. */
  askAgain(): void {
    this.step = "form";
  }

  #showProblem(error: unknown): void {
    const labels = messages.accountPages;
    if (!(error instanceof AuthRequestError)) {
      this.formProblem = [labels.unexpectedAnswer];
    } else if (error.code === "email_not_configured") {
      // Email was turned off after this page loaded.
      this.step = "off";
    } else if (error.code === "invalid_fields" && error.fields.email) {
      this.emailError = error.fields.email.message;
    } else if (error.code === "too_many_password_resets" && error.retryAfterSeconds !== null) {
      this.formProblem = [error.message, labels.signInAgainIn(error.retryAfterSeconds)];
    } else {
      this.formProblem = [error.message];
    }
  }
}
