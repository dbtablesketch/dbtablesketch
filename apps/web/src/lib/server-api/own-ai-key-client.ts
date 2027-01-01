// A person's own AI key (AI-13.1, AI-13.8): `GET`, `PUT` and `DELETE /api/account/assistant-key` and
// `POST /api/account/assistant-key/test`, for whoever is signed in. The key is only ever sent, never
// answered. Refusals are `AuthRequestError`s, as in `assistant-settings-client.ts`.
import type {
  KeyProvider,
  OwnKeySave,
  OwnKeySettings,
  RestReason,
} from "#lib/features/assistant-settings/own-key-state.svelte.ts";
import { failureOf, textOf } from "#lib/server-api/assistant-settings-client.ts";
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

const ownKeyPath = "/api/account/assistant-key";

const restReasons: readonly RestReason[] = ["own_keys_off", "address_gone", "key_required"];

/** The endpoints of one's own AI key, on a `fetch` that tests can replace. */
export class OwnAiKeyClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  async readSettings(): Promise<OwnKeySettings> {
    return ownKeySettingsOf(await this.#requester.send("GET", ownKeyPath));
  }

  /** Answers the settings after the save. Without a key in it the saved one stays. */
  async saveSettings({ provider, model, usesInstance, key }: OwnKeySave): Promise<OwnKeySettings> {
    const body = {
      provider,
      model,
      uses_instance: usesInstance,
      ...(key === undefined ? {} : { key }),
    };
    return ownKeySettingsOf(await this.#requester.send("PUT", ownKeyPath, body));
  }

  async deleteKey(): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", ownKeyPath);
  }

  /** Answers the model that passed, after two minutes at most. */
  async sendTestRequest(): Promise<string> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "POST",
      `${ownKeyPath}/test`,
    );
    return textOf(answer.model);
  }
}

/** The settings from the server's answer; a missing or unknown value reads as if it were not set. */
function ownKeySettingsOf(answer: Record<string, unknown>): OwnKeySettings {
  const instanceProvider = fieldsOf(answer.instance_provider);
  return {
    providers: Array.isArray(answer.providers) ? answer.providers.map(keyProviderOf) : [],
    provider: textOf(answer.provider) || null,
    model: textOf(answer.model),
    isKeySet: answer.key_set === true,
    usesInstance: answer.uses_instance === true,
    instanceProvider: instanceProvider && {
      host: textOf(instanceProvider.host),
      model: textOf(instanceProvider.model),
    },
    restReason: restReasons.find((reason) => reason === answer.rest_reason) ?? null,
    lastFailure: failureOf(answer.last_failure),
  };
}

function keyProviderOf(value: unknown): KeyProvider {
  const provider = fieldsOf(value) ?? {};
  return {
    id: textOf(provider.id),
    name: textOf(provider.name),
    host: textOf(provider.host),
    isEncrypted: provider.is_encrypted !== false,
  };
}

function fieldsOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}
