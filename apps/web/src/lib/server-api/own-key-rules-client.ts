// What the admin decides about people's own AI keys (AI-13.5): two fields of `GET` and
// `PUT /api/instance/assistant`, apart from the assistant's own settings in `assistant-settings-client.ts`,
// since each change of these is saved at once.
import type {
  OwnKeyAddress,
  OwnKeyRules,
  OwnKeyRulesChanges,
} from "#lib/features/assistant-settings/own-key-rules-state.svelte.ts";
import {
  assistantSettingsPath,
  providerKinds,
  textOf,
} from "#lib/server-api/assistant-settings-client.ts";
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

export class OwnKeyRulesClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  async readRules(): Promise<OwnKeyRules> {
    return ownKeyRulesOf(await this.#requester.send("GET", assistantSettingsPath));
  }

  /** Answers the rules after the save. The addresses are the whole list, a new one without an id. */
  async saveRules({ areAllowed, addresses }: OwnKeyRulesChanges): Promise<OwnKeyRules> {
    const body = {
      ...(areAllowed === undefined ? {} : { own_keys_allowed: areAllowed }),
      ...(addresses === undefined ? {} : { own_key_addresses: addresses }),
    };
    return ownKeyRulesOf(await this.#requester.send("PUT", assistantSettingsPath, body));
  }
}

function ownKeyRulesOf(answer: Record<string, unknown>): OwnKeyRules {
  const wireKeysSetByEnvironment: unknown[] = Array.isArray(answer.set_by_environment)
    ? answer.set_by_environment
    : [];
  return {
    areAllowed: answer.own_keys_allowed !== false,
    addresses: Array.isArray(answer.own_key_addresses)
      ? answer.own_key_addresses.map(ownKeyAddressOf)
      : [],
    isAllowedSetByEnvironment: wireKeysSetByEnvironment.includes("own_keys_allowed"),
    areAddressesSetByEnvironment: wireKeysSetByEnvironment.includes("own_key_addresses"),
  };
}

function ownKeyAddressOf(value: unknown): OwnKeyAddress {
  const address = (value ?? {}) as Record<string, unknown>;
  return {
    id: textOf(address.id),
    name: textOf(address.name),
    kind: providerKinds.find((kind) => kind === address.kind) ?? "openai_compatible",
    address: textOf(address.address),
    peopleCount: typeof address.people_count === "number" ? address.people_count : 0,
  };
}
