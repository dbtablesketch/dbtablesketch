// The assistant's settings (AI-01.1 to AI-01.3, AI-11.1) for the instance admin: `GET` and
// `PUT /api/instance/assistant` and `POST /api/instance/assistant/test`. The key is only ever sent,
// never answered. Refusals are `AuthRequestError`s: field errors under the wire keys below, and for a
// test request that failed `assistant_failed`, with `step`, `status` and `provider_code` in its details.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** The kinds of API a provider can speak, in the order the page lists them. */
export const providerKinds = ["openai_compatible", "anthropic"] as const;

export type ProviderKind = (typeof providerKinds)[number];

/** Each field's key in the API, which is also the key of its error. */
export const assistantFieldWireKeys = {
  isEnabled: "enabled",
  kind: "kind",
  address: "address",
  model: "model",
  key: "key",
  maxAnswerTokens: "max_answer_tokens",
  reasoningEffort: "reasoning_effort",
  messagesPerDay: "messages_per_day",
} as const;

export type AssistantField = keyof typeof assistantFieldWireKeys;

/** The last question that failed (AI-11.3). */
export type AssistantFailure = {
  /** When, in UTC. */
  at: string;
  /** The provider's HTTP status; null when it gave none. */
  status: number | null;
  code: string;
};

/** What everybody together used in the last 30 days (AI-11.8), never by person. */
export type AssistantUsage = {
  messages: number;
  /** As far as the provider told them. */
  inputTokens: number;
  outputTokens: number;
};

/** The settings in use, as the server answers them. */
export type AssistantSettings = {
  isEnabled: boolean;
  /** The code of what keeps the assistant from working although it is on; null when it works or is off. */
  problem: string | null;
  kind: ProviderKind;
  address: string;
  model: string;
  isKeySet: boolean;
  maxAnswerTokens: number;
  /** Empty when none is sent. */
  reasoningEffort: string;
  /** Null for no limit. */
  messagesPerDay: number | null;
  /** The fields the environment sets, which cannot be saved (AI-01.3). */
  fieldsSetByEnvironment: AssistantField[];
  lastFailure: AssistantFailure | null;
  recentUsage: AssistantUsage;
};

/** What a save changes; a field left out keeps its value. */
export type AssistantSettingsChanges = {
  isEnabled?: boolean;
  kind?: ProviderKind;
  address?: string;
  model?: string;
  /** Null to forget the saved key. */
  key?: string | null;
  maxAnswerTokens?: number;
  reasoningEffort?: string;
  messagesPerDay?: number | null;
};

export const assistantSettingsPath = "/api/instance/assistant";

/** The assistant's settings endpoints, on a `fetch` that tests can replace. */
export class AssistantSettingsClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/assistant` (the admin only). */
  async readSettings(): Promise<AssistantSettings> {
    return assistantSettingsOf(await this.#requester.send("GET", assistantSettingsPath));
  }

  /** `PUT /api/instance/assistant` with only the changed fields; answers the settings after the save. */
  async saveSettings(changes: AssistantSettingsChanges): Promise<AssistantSettings> {
    const body = Object.fromEntries(
      Object.entries(changes).map(([field, value]) => [
        assistantFieldWireKeys[field as AssistantField],
        value,
      ]),
    );
    return assistantSettingsOf(await this.#requester.send("PUT", assistantSettingsPath, body));
  }

  /** `POST /api/instance/assistant/test`: answers the model that passed, after two minutes at most. */
  async sendTestRequest(): Promise<string> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "POST",
      `${assistantSettingsPath}/test`,
    );
    return textOf(answer.model);
  }
}

/** The text, empty for anything else. */
export function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The settings from the server's answer; a missing or unknown value reads as its default. */
function assistantSettingsOf(answer: Record<string, unknown>): AssistantSettings {
  const wireKeysSetByEnvironment = Array.isArray(answer.set_by_environment)
    ? (answer.set_by_environment as unknown[])
    : [];
  return {
    isEnabled: answer.enabled === true,
    problem: textOf(answer.problem) || null,
    kind: providerKinds.find((kind) => kind === answer.kind) ?? "openai_compatible",
    address: textOf(answer.address),
    model: textOf(answer.model),
    isKeySet: answer.key_set === true,
    maxAnswerTokens:
      typeof answer.max_answer_tokens === "number" ? answer.max_answer_tokens : 16_000,
    reasoningEffort: textOf(answer.reasoning_effort),
    messagesPerDay: typeof answer.messages_per_day === "number" ? answer.messages_per_day : null,
    fieldsSetByEnvironment: (Object.keys(assistantFieldWireKeys) as AssistantField[]).filter(
      (field) => wireKeysSetByEnvironment.includes(assistantFieldWireKeys[field]),
    ),
    lastFailure: failureOf(answer.last_failure),
    recentUsage: usageOf(answer.last_30_days),
  };
}

function usageOf(value: unknown): AssistantUsage {
  const usage = (typeof value === "object" && value !== null ? value : {}) as Record<
    string,
    unknown
  >;
  const numberOf = (count: unknown) => (typeof count === "number" ? count : 0);
  return {
    messages: numberOf(usage.messages),
    inputTokens: numberOf(usage.input_tokens),
    outputTokens: numberOf(usage.output_tokens),
  };
}

/** A failure from the server's answer, null for none. */
export function failureOf(value: unknown): AssistantFailure | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const failure = value as Record<string, unknown>;
  return {
    at: textOf(failure.at),
    status: typeof failure.status === "number" ? failure.status : null,
    code: textOf(failure.code),
  };
}
