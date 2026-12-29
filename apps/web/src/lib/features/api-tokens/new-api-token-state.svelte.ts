// New token on /settings/tokens (AP-01.8): what is typed, why the server refused it, and the token just
// made. The token is in this state alone, and gone once the dialog closes.
import { isSignedOut } from "#lib/features/teams/request-problem.ts";
import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
import type {
  ApiToken,
  ApiTokenLifetimeInDays,
  ApiTokenScope,
  IssuedApiToken,
  NewApiToken,
} from "#lib/server-api/api-tokens-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import type { ApiTokenDraft } from "./api-token-draft.ts";

export type NewApiTokenPorts = {
  makeToken(newToken: NewApiToken): Promise<IssuedApiToken>;
  /** The token is stored; its text stays here. */
  onMade(token: ApiToken): void;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

/** The page's own words for a failure that has none of the server's. */
export type NewApiTokenTexts = {
  unexpectedAnswer: string;
  signInAgainIn(seconds: number): string;
};

/** The fields the server can refuse, by the API's names. */
type FieldName = "name" | "current_password";

export class NewApiTokenState {
  isOpen = $state(false);
  name = $state("");
  /** Null for the person's own diagrams. */
  teamId = $state<string | null>(null);
  scope = $state<ApiTokenScope>("read");
  lifetimeInDays = $state<ApiTokenLifetimeInDays>(90);
  password = $state("");

  isMaking = $state(false);
  fieldErrors = $state.raw<Partial<Record<FieldName, string>>>({});
  problem = $state.raw<string[] | null>(null);
  /** The account has no password, and the last sign-in at the provider is too long ago (TM-08.9). */
  isSignInAgainNeeded = $state(false);
  /** Whether the way to the provider led back here with what was typed. */
  isDraftNoticeShown = $state(false);
  /** The token just made, the only time it is shown. */
  issuedText = $state<string | null>(null);

  readonly #ports: NewApiTokenPorts;
  readonly #texts: NewApiTokenTexts;

  constructor(ports: NewApiTokenPorts, texts: NewApiTokenTexts) {
    this.#ports = ports;
    this.#texts = texts;
  }

  open(): void {
    this.#clear();
    this.isOpen = true;
  }

  /** Opens with what was typed before the way to the provider; `problem` says why that did not work. */
  openWithDraft(draft: ApiTokenDraft, problem: string | null): void {
    this.#clear();
    this.name = draft.name;
    this.teamId = draft.teamId;
    this.scope = draft.scope;
    this.lifetimeInDays = draft.lifetimeInDays;
    this.problem = problem === null ? null : [problem];
    this.isDraftNoticeShown = problem === null;
    this.isOpen = true;
  }

  /** Closes and forgets everything typed and the token, but not while the server answers. */
  close(): void {
    if (this.isMaking) {
      return;
    }
    this.#clear();
    this.isOpen = false;
  }

  async make(hasPassword: boolean): Promise<void> {
    if (this.isMaking) {
      return;
    }
    this.isMaking = true;
    this.#clearRefusal();
    try {
      const issued = await this.#ports.makeToken({
        name: this.name,
        teamId: this.teamId,
        scope: this.scope,
        lifetimeInDays: this.lifetimeInDays,
        ...(hasPassword ? { currentPassword: this.password } : {}),
      });
      this.password = "";
      this.issuedText = issued.text;
      this.#ports.onMade(issued.stored);
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      this.#showRefusal(error);
    } finally {
      this.isMaking = false;
    }
  }

  #showRefusal(error: unknown): void {
    if (!(error instanceof AuthRequestError)) {
      this.problem = [this.#texts.unexpectedAnswer];
    } else if (error.code === "wrong_password") {
      this.fieldErrors = {
        current_password: error.fields.current_password?.message ?? error.message,
      };
    } else if (error.code === "sign_in_again") {
      this.isSignInAgainNeeded = true;
    } else if (error.code === "not_found") {
      this.problem = [apiTokenMessages.teamGone];
    } else if (error.fields.name !== undefined) {
      this.fieldErrors = { name: error.fields.name.message };
    } else {
      this.problem =
        error.retryAfterSeconds === null
          ? [error.message]
          : [error.message, this.#texts.signInAgainIn(error.retryAfterSeconds)];
    }
  }

  #clearRefusal(): void {
    this.fieldErrors = {};
    this.problem = null;
    this.isSignInAgainNeeded = false;
    this.isDraftNoticeShown = false;
  }

  #clear(): void {
    this.name = "";
    this.teamId = null;
    this.scope = "read";
    this.lifetimeInDays = 90;
    this.password = "";
    this.issuedText = null;
    this.#clearRefusal();
  }
}
