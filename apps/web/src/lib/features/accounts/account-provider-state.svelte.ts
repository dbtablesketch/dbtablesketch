// How the account signs in, on /settings/account (TM-08.6, TM-08.9): whether it has a password and is
// connected to the provider, connecting and disconnecting it, and signing in at the provider again. The
// requests come in as functions, so the page on the server and the design preview share it.
import type { AccountUser } from "#lib/server-api/account-client.ts";
import type { PublicInstance } from "#lib/server-api/auth-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

export type AccountProviderPorts = {
  readAccount(): Promise<AccountUser>;
  readPublicInstance(): Promise<Pick<PublicInstance, "providerName" | "isPasswordSignInOn">>;
  /** Each way to the provider answers its address. */
  connect(currentPassword: string): Promise<string>;
  signInAgain(): Promise<string>;
  disconnect(currentPassword: string): Promise<void>;
  /** Opens the provider's address in place of the page. */
  leaveTo(address: string): void;
  onSignedOut(): void;
};

/** The page's own words for a failure that has none of the server's. */
export type AccountProviderTexts = {
  unexpectedAnswer: string;
  signInAgainIn(seconds: number): string;
};

export class AccountProviderState {
  /** Null until the server answered, or when it could not. */
  account = $state.raw<AccountUser | null>(null);
  /** Null while people can sign in at no provider. */
  providerName = $state<string | null>(null);
  isPasswordSignInOn = $state(true);
  hasLoadFailed = $state(false);
  isBusy = $state(false);
  /** Why the last action failed. */
  problem = $state.raw<string[] | null>(null);
  passwordError = $state<string | null>(null);

  /** An account counts as one with a password until the server says otherwise. */
  readonly hasPassword = $derived(this.account?.has_password ?? true);
  readonly isConnected = $derived(this.account?.provider_connected ?? false);

  readonly #ports: AccountProviderPorts;
  readonly #texts: AccountProviderTexts;

  constructor(ports: AccountProviderPorts, texts: AccountProviderTexts) {
    this.#ports = ports;
    this.#texts = texts;
  }

  async load(): Promise<void> {
    this.hasLoadFailed = false;
    try {
      const [account, publicInstance] = await Promise.all([
        this.#ports.readAccount(),
        this.#ports.readPublicInstance(),
      ]);
      this.account = account;
      this.providerName = publicInstance.providerName;
      this.isPasswordSignInOn = publicInstance.isPasswordSignInOn;
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      this.hasLoadFailed = true;
    }
  }

  /** Whether the person could still sign in without the provider (TM-08.6, TM-08.8). */
  canDisconnect(isInstanceAdmin: boolean): boolean {
    return this.hasPassword && (this.isPasswordSignInOn || isInstanceAdmin);
  }

  /** `beforeLeaving` runs once the server let the person go to the provider. */
  async connect(currentPassword: string, beforeLeaving: () => void): Promise<void> {
    await this.#run(async () => {
      const address = await this.#ports.connect(currentPassword);
      beforeLeaving();
      this.#ports.leaveTo(address);
    });
  }

  async signInAgain(beforeLeaving: () => void): Promise<void> {
    await this.#run(async () => {
      const address = await this.#ports.signInAgain();
      beforeLeaving();
      this.#ports.leaveTo(address);
    });
  }

  /** Whether the account is disconnected now. */
  async disconnect(currentPassword: string): Promise<boolean> {
    return this.#run(async () => {
      await this.#ports.disconnect(currentPassword);
      if (this.account !== null) {
        this.account = { ...this.account, provider_connected: false, teams_from_provider: [] };
      }
    });
  }

  clearProblems(): void {
    this.problem = null;
    this.passwordError = null;
  }

  async #run(steps: () => Promise<void>): Promise<boolean> {
    if (this.isBusy) {
      return false;
    }
    this.isBusy = true;
    this.clearProblems();
    try {
      await steps();
      return true;
    } catch (error) {
      this.#showFailure(error);
      return false;
    } finally {
      this.isBusy = false;
    }
  }

  #showFailure(error: unknown): void {
    if (!(error instanceof AuthRequestError)) {
      this.problem = [this.#texts.unexpectedAnswer];
    } else if (error.code === "unauthenticated") {
      // Not every 401: a provider that cannot be asked answers `sign_in_failed`.
      this.#ports.onSignedOut();
    } else if (error.code === "wrong_password") {
      this.passwordError = error.fields.current_password?.message ?? error.message;
    } else {
      this.problem =
        error.retryAfterSeconds === null
          ? [error.message]
          : [error.message, this.#texts.signInAgainIn(error.retryAfterSeconds)];
    }
  }
}

function isSignedOut(error: unknown): boolean {
  return error instanceof AuthRequestError && error.status === 401;
}
