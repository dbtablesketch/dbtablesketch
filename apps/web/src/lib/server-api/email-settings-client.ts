// The email settings (SV-11.1 to SV-11.4) for the server build's /settings/instance: `GET` and
// `PUT /api/instance/email` and `POST /api/instance/email/test`. The password is only ever sent,
// never answered. Refusals are `AuthRequestError`s: field errors under the wire keys below, and for
// a test mail that was not sent `email_failed`, with `step` and `reply` in its details.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** How the connection to the mail server is protected, in the order the page lists them. */
export const smtpSecurities = ["starttls", "tls", "none"] as const;

export type SmtpSecurity = (typeof smtpSecurities)[number];

/** Each field's key in the API, which is also the key of its error. */
export const emailFieldWireKeys = {
  isEnabled: "enabled",
  host: "host",
  port: "port",
  security: "security",
  username: "username",
  password: "password",
  senderAddress: "sender_address",
  senderName: "sender_name",
} as const;

export type EmailField = keyof typeof emailFieldWireKeys;

/** The settings in use, as the server answers them. */
export type EmailSettings = {
  isEnabled: boolean;
  /** The code of what keeps email from working although it is on; null when it works or is off. */
  problem: string | null;
  host: string;
  port: number;
  security: SmtpSecurity;
  username: string;
  isPasswordSet: boolean;
  senderAddress: string;
  senderName: string;
  /** Whether the server has the address that the links in mails start with. */
  isPublicUrlSet: boolean;
  /** The fields the environment sets, which cannot be saved (SV-11.3). */
  fieldsSetByEnvironment: EmailField[];
};

/** What a save changes; a field left out keeps its value. */
export type EmailSettingsChanges = {
  isEnabled?: boolean;
  host?: string;
  /** Null for the usual port of the security. */
  port?: number | null;
  security?: SmtpSecurity;
  username?: string;
  password?: string;
  senderAddress?: string;
  senderName?: string;
};

const emailSettingsPath = "/api/instance/email";

/** The email settings endpoints, on a `fetch` that tests can replace. */
export class EmailSettingsClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/email` (the admin only). */
  async readSettings(): Promise<EmailSettings> {
    return emailSettingsOf(await this.#requester.send("GET", emailSettingsPath));
  }

  /** `PUT /api/instance/email` with only the changed fields; answers the settings after the save. */
  async saveSettings(changes: EmailSettingsChanges): Promise<EmailSettings> {
    const body = Object.fromEntries(
      Object.entries(changes).map(([field, value]) => [
        emailFieldWireKeys[field as EmailField],
        value,
      ]),
    );
    return emailSettingsOf(await this.#requester.send("PUT", emailSettingsPath, body));
  }

  /** `POST /api/instance/email/test`: answers the address the mail server took the mail for. */
  async sendTestMail(): Promise<string> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "POST",
      `${emailSettingsPath}/test`,
    );
    return textOf(answer.recipient);
  }
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The settings from the server's answer; a missing or unknown value reads as its default. */
function emailSettingsOf(answer: Record<string, unknown>): EmailSettings {
  const wireKeysSetByEnvironment = Array.isArray(answer.set_by_environment)
    ? (answer.set_by_environment as unknown[])
    : [];
  return {
    isEnabled: answer.enabled === true,
    problem: textOf(answer.problem) || null,
    host: textOf(answer.host),
    port: typeof answer.port === "number" ? answer.port : 587,
    security: smtpSecurities.find((security) => security === answer.security) ?? "starttls",
    username: textOf(answer.username),
    isPasswordSet: answer.password_set === true,
    senderAddress: textOf(answer.sender_address),
    senderName: textOf(answer.sender_name),
    isPublicUrlSet: answer.public_url_set === true,
    fieldsSetByEnvironment: (Object.keys(emailFieldWireKeys) as EmailField[]).filter((field) =>
      wireKeysSetByEnvironment.includes(emailFieldWireKeys[field]),
    ),
  };
}
