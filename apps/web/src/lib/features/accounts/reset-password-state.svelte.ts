// Using a reset link (AC-05.4, AC-05.5): the token of the link, the new password and what became of
// it. The token stays in this object: no address, history entry or storage holds it.
import { messages } from "#lib/i18n/en.ts";
import type { NewPasswordDetails } from "#lib/server-api/password-reset-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

/** What the page asks for, which the design preview answers itself. */
export type ResetPasswordPorts = {
  setNewPassword: (details: NewPasswordDetails) => Promise<void>;
  /** The password is set: opens the sign-in page. */
  onPasswordSet: () => void;
};

export class ResetPasswordState {
  /** `link-missing` without a token, as after a reload; `link-not-working` once the server said so. */
  step = $state<"reading" | "form" | "link-missing" | "link-not-working">("reading");
  password = $state("");
  isSubmitting = $state(false);
  passwordError = $state<string | null>(null);
  formProblem = $state<string[] | null>(null);

  readonly #ports: ResetPasswordPorts;
  #token = "";

  constructor(ports: ResetPasswordPorts) {
    this.#ports = ports;
  }

  /** Starts with the link's token, the text after its `#`. */
  open(token: string): void {
    this.#token = token;
    this.password = "";
    this.passwordError = null;
    this.formProblem = null;
    this.step = token === "" ? "link-missing" : "form";
  }

  async submit(): Promise<void> {
    if (this.isSubmitting) {
      return;
    }
    this.isSubmitting = true;
    this.passwordError = null;
    this.formProblem = null;
    try {
      await this.#ports.setNewPassword({ token: this.#token, password: this.password });
      this.#token = "";
      this.password = "";
      this.#ports.onPasswordSet();
    } catch (error) {
      this.#showProblem(error);
    } finally {
      this.isSubmitting = false;
    }
  }

  #showProblem(error: unknown): void {
    if (!(error instanceof AuthRequestError)) {
      this.formProblem = [messages.accountPages.unexpectedAnswer];
    } else if (error.code === "reset_link_not_found") {
      this.#token = "";
      this.password = "";
      this.step = "link-not-working";
    } else if (error.code === "invalid_fields" && error.fields.password) {
      // The link keeps working after a password that breaks its rule.
      this.passwordError = error.fields.password.message;
    } else {
      this.formProblem = [error.message];
    }
  }
}
