// What the admin decides about people's own AI keys (AI-13.5): whether they can use one, and the
// addresses they can choose beside the public providers. Each change is saved at once. The requests come
// in as functions, so the page on the server and the design preview share it.
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";
import type { ProviderKind } from "#lib/server-api/assistant-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

const labels = assistantSettingsMessages.ownKeys;

export type OwnKeyAddress = {
  id: string;
  name: string;
  kind: ProviderKind;
  address: string;
  /** How many people have a key for it, and never who. */
  peopleCount: number;
};

export type OwnKeyRules = {
  areAllowed: boolean;
  addresses: OwnKeyAddress[];
  /** What the environment sets can be read but not changed (AI-01.3). */
  isAllowedSetByEnvironment: boolean;
  areAddressesSetByEnvironment: boolean;
};

/** An address of the list as it is saved; a new one has no id yet. */
export type SavedOwnKeyAddress = Pick<OwnKeyAddress, "name" | "kind" | "address"> & { id?: string };

export type OwnKeyRulesChanges = { areAllowed?: boolean; addresses?: SavedOwnKeyAddress[] };

export type OwnKeyRulesPorts = {
  readRules(): Promise<OwnKeyRules>;
  /** Answers the rules after the save. */
  saveRules(changes: OwnKeyRulesChanges): Promise<OwnKeyRules>;
};

type NewAddress = { name: string; kind: ProviderKind; address: string };

const emptyAddress: NewAddress = { name: "", kind: "openai_compatible", address: "" };

export class OwnKeyRulesState {
  rules = $state.raw<OwnKeyRules | null>(null);
  hasLoadFailed = $state(false);
  /** What the switch shows, which goes back when the save fails. */
  areAllowed = $state(true);
  newAddress = $state<NewAddress>({ ...emptyAddress });
  fieldErrors = $state.raw<Partial<Record<"name" | "address", string>>>({});
  problem = $state<string | null>(null);
  notice = $state("");
  isSaving = $state(false);
  /** Whether keys for the typed address would travel unencrypted (AI-11.2). */
  readonly isUnencrypted = $derived(/^http:/i.test(this.newAddress.address.trim()));

  readonly #ports: OwnKeyRulesPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: OwnKeyRulesPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  async load(): Promise<void> {
    this.hasLoadFailed = false;
    try {
      this.#show(await this.#ports.readRules());
    } catch {
      this.hasLoadFailed = true;
    }
  }

  async saveAllowed(): Promise<void> {
    const { areAllowed } = this;
    const problem = await this.#save(
      { areAllowed },
      areAllowed ? labels.turnedOn : labels.turnedOff,
    );
    if (problem !== null) {
      this.areAllowed = this.rules?.areAllowed ?? true;
      this.problem = problem;
    }
  }

  async addAddress(): Promise<void> {
    const name = this.newAddress.name.trim();
    const address = this.newAddress.address.trim();
    this.notice = "";
    this.problem = null;
    this.fieldErrors = {
      ...(name === "" ? { name: labels.nameRequired } : {}),
      ...(/^https?:\/\/[^/\s]/i.test(address) ? {} : { address: labels.addressInvalid }),
    };
    if (this.rules === null || Object.keys(this.fieldErrors).length > 0) {
      return;
    }
    const added = { name, kind: this.newAddress.kind, address };
    this.problem = await this.#save(
      { addresses: [...this.rules.addresses.map(savedAddressOf), added] },
      labels.added(name),
    );
    if (this.problem === null) {
      this.newAddress = { ...emptyAddress };
    }
  }

  /** Answers why the address is still there; null once it is gone. */
  async removeAddress({ id, name }: OwnKeyAddress): Promise<string | null> {
    const remaining = this.rules?.addresses.filter((address) => address.id !== id) ?? [];
    return this.#save({ addresses: remaining.map(savedAddressOf) }, labels.removed(name));
  }

  /** Answers why it was not saved. */
  async #save(changes: OwnKeyRulesChanges, doneNotice: string): Promise<string | null> {
    if (this.isSaving) {
      return labels.busy;
    }
    this.isSaving = true;
    this.notice = "";
    this.problem = null;
    try {
      this.#show(await this.#ports.saveRules(changes));
      this.notice = doneNotice;
      return null;
    } catch (error) {
      // The whole list has one error, which says what an address needs.
      const listError =
        error instanceof AuthRequestError ? error.fields.own_key_addresses : undefined;
      return listError?.message ?? problemMessageOf(error, this.#unexpectedAnswer);
    } finally {
      this.isSaving = false;
    }
  }

  #show(rules: OwnKeyRules): void {
    this.rules = rules;
    this.areAllowed = rules.areAllowed;
  }
}

function savedAddressOf({ id, name, kind, address }: OwnKeyAddress): SavedOwnKeyAddress {
  return { id, name, kind, address };
}
