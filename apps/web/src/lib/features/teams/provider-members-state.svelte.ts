// The state of Members from the provider on a team's page (TM-10.1, TM-10.6): the values of the
// provider's claim whose people the team takes. It is hidden until the server says that the instance's
// admin has named the claim. The requests come in as functions, so the page on the server and the design
// preview share it.
import type { ClaimValue } from "#lib/server-api/single-sign-on-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { isRefusal, isSignedOut, problemMessageOf } from "./request-problem.ts";

export type ProviderMembersPorts = {
  /** What the provider is called; null while people can sign in at none. */
  readProviderName(): Promise<string | null>;
  listClaimValues(): Promise<ClaimValue[]>;
  addClaimValue(claimValue: ClaimValue): Promise<void>;
  removeClaimValue(value: string): Promise<void>;
  /** The person's role in the team is lower now, or they are not in it any more. */
  onForbidden(): void;
  onSignedOut(): void;
};

/** The section's own words, for what the server does not say. */
export type ProviderMembersTexts = {
  unexpectedAnswer: string;
  added(value: string, roleName: string): string;
  removed(value: string): string;
  roleNames: Record<ClaimValue["role"], string>;
};

export type ProviderMembersView =
  | { kind: "hidden" }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; claimValues: ClaimValue[] };

export class ProviderMembersState {
  view = $state.raw<ProviderMembersView>({ kind: "hidden" });
  providerName = $state("");
  /** The value whose removal is asked about; it stays while the question fades out. */
  removedValue = $state<string | null>(null);
  isAskingToRemove = $state(false);
  isBusy = $state(false);
  /** What the last action did. */
  notice = $state("");
  /** Why the last action failed: in the open question, or in the section without one. */
  problem = $state<string | null>(null);
  valueError = $state<string | null>(null);

  readonly #ports: ProviderMembersPorts;
  readonly #texts: ProviderMembersTexts;

  constructor(ports: ProviderMembersPorts, texts: ProviderMembersTexts) {
    this.#ports = ports;
    this.#texts = texts;
  }

  async load(): Promise<void> {
    // Without a provider there is nothing to ask for, and a server that cannot say has none.
    const providerName = await this.#ports.readProviderName().catch(() => null);
    if (providerName === null) {
      this.view = { kind: "hidden" };
      return;
    }
    this.providerName = providerName;
    await this.#readValues();
  }

  /** Adds the value, or gives one that is there the role; whether it did. */
  async add(claimValue: ClaimValue): Promise<boolean> {
    const value = claimValue.value.trim();
    return this.#run(async () => {
      await this.#ports.addClaimValue({ value, role: claimValue.role });
      await this.#readValues();
      this.notice = this.#texts.added(value, this.#texts.roleNames[claimValue.role]);
    });
  }

  askToRemove(value: string): void {
    this.#clearMessages();
    this.removedValue = value;
    this.isAskingToRemove = true;
  }

  closeQuestion(): void {
    if (!this.isBusy) {
      this.isAskingToRemove = false;
      this.problem = null;
    }
  }

  async remove(): Promise<void> {
    const value = this.removedValue;
    if (value === null || !this.isAskingToRemove) {
      return;
    }
    await this.#run(async () => {
      await this.#ports.removeClaimValue(value);
      await this.#readValues();
      this.isAskingToRemove = false;
      this.notice = this.#texts.removed(value);
    });
  }

  async #readValues(): Promise<void> {
    try {
      this.view = { kind: "ready", claimValues: await this.#ports.listClaimValues() };
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
      } else if (isRefusal(error, "not_found") || isRefusal(error, "forbidden")) {
        // No claim is named, or the person does not run the team any more.
        this.isAskingToRemove = false;
        this.view = { kind: "hidden" };
      } else {
        this.isAskingToRemove = false;
        this.view = {
          kind: "failed",
          reason: problemMessageOf(error, this.#texts.unexpectedAnswer),
        };
      }
    }
  }

  /** Runs one action at a time and shows why it failed; whether it went through. */
  async #run(steps: () => Promise<void>): Promise<boolean> {
    if (this.isBusy) {
      return false;
    }
    this.isBusy = true;
    this.#clearMessages();
    try {
      await steps();
      return true;
    } catch (error) {
      await this.#showFailure(error);
      return false;
    } finally {
      this.isBusy = false;
    }
  }

  async #showFailure(error: unknown): Promise<void> {
    if (isSignedOut(error)) {
      this.isAskingToRemove = false;
      this.#ports.onSignedOut();
      return;
    }
    if (isRefusal(error, "forbidden")) {
      this.isAskingToRemove = false;
      this.view = { kind: "hidden" };
      this.#ports.onForbidden();
      return;
    }
    const valueError = error instanceof AuthRequestError ? error.fields.value : undefined;
    if (valueError !== undefined) {
      this.valueError = valueError.message;
      return;
    }
    this.problem = problemMessageOf(error, this.#texts.unexpectedAnswer);
    if (isRefusal(error, "not_found")) {
      // Somebody else removed the value, or the claim is not named any more.
      this.isAskingToRemove = false;
      await this.#readValues();
    }
  }

  #clearMessages(): void {
    this.notice = "";
    this.problem = null;
    this.valueError = null;
  }
}
