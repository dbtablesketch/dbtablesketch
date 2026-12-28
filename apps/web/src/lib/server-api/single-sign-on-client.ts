// Single sign-on for the server build's settings: the provider of the instance (TM-08.1, TM-08.8), `GET`
// and `PUT /api/instance/single-sign-on`, and the values of the provider's claim whose people a team
// takes (TM-10.1, TM-10.6), below `/api/teams/{team_id}/claim-values`. The client secret is only ever
// sent, never answered. Refusals are `AuthRequestError`s with field errors under the wire keys below.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";
import type { InvitedRole } from "#lib/server-api/teams-client.ts";

/** Each field's key in the API, which is also the key of its error. */
export const singleSignOnFieldWireKeys = {
  issuer: "issuer",
  clientId: "client_id",
  clientSecret: "client_secret",
  buttonName: "button_name",
  createsAccounts: "sso_creates_accounts",
  requiredClaim: "required_claim",
  requiredClaimValue: "required_claim_value",
  groupsClaim: "sso_groups_claim",
  sessionHours: "sso_session_hours",
  isPasswordSignInOn: "password_sign_in",
} as const;

export type SingleSignOnField = keyof typeof singleSignOnFieldWireKeys;

export const singleSignOnFields = Object.keys(singleSignOnFieldWireKeys) as SingleSignOnField[];

/** The settings in use, as the server answers them. */
export type SingleSignOnSettings = {
  /** The code of what keeps signing in at the provider from working; null when it works or is off. */
  problem: string | null;
  /** Empty for no provider. */
  issuer: string;
  clientId: string;
  isClientSecretSet: boolean;
  /** Empty for the usual name. */
  buttonName: string;
  createsAccounts: boolean;
  requiredClaim: string;
  requiredClaimValue: string;
  /** The claim that names the teams, empty for none. */
  groupsClaim: string;
  sessionHours: number;
  isPasswordSignInOn: boolean;
  /** How many people have not connected their account to the provider yet; null without one. */
  peopleNotConnected: number | null;
  /** The address the admin enters at the provider; null while the server has no public URL. */
  redirectAddress: string | null;
  /** The fields the environment sets, which cannot be saved. */
  fieldsSetByEnvironment: SingleSignOnField[];
};

/** What a save changes; a field left out keeps its value. */
export type SingleSignOnChanges = {
  issuer?: string;
  clientId?: string;
  clientSecret?: string;
  buttonName?: string;
  createsAccounts?: boolean;
  requiredClaim?: string;
  requiredClaimValue?: string;
  groupsClaim?: string;
  sessionHours?: number;
  isPasswordSignInOn?: boolean;
};

/** A value of the provider's claim, and the role its people get in the team. */
export type ClaimValue = { value: string; role: InvitedRole };

const settingsPath = "/api/instance/single-sign-on";

/** The single sign-on endpoints, on a `fetch` that tests can replace. */
export class SingleSignOnClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/single-sign-on` (the admin only). */
  async readSettings(): Promise<SingleSignOnSettings> {
    return settingsOf(await this.#requester.send("GET", settingsPath));
  }

  /** `PUT /api/instance/single-sign-on` with only the changed fields; the settings after the save. */
  async saveSettings(changes: SingleSignOnChanges): Promise<SingleSignOnSettings> {
    const body = Object.fromEntries(
      Object.entries(changes).map(([field, value]) => [
        singleSignOnFieldWireKeys[field as SingleSignOnField],
        value,
      ]),
    );
    return settingsOf(await this.#requester.send("PUT", settingsPath, body));
  }

  /** `GET`: by name; 404 `not_found` while the instance's admin has named no claim. */
  async listClaimValues(teamId: string): Promise<ClaimValue[]> {
    const answer = await this.#requester.send<unknown>("GET", claimValuesPath(teamId));
    return Array.isArray(answer) ? answer.map(claimValueOf) : [];
  }

  /** `POST`: also gives a value the team has the other role. */
  async addClaimValue(teamId: string, { value, role }: ClaimValue): Promise<void> {
    await this.#requester.send<unknown>("POST", claimValuesPath(teamId), { value, role });
  }

  /** `DELETE` with the value in the body: some providers name a group `/staff/leads`. */
  async removeClaimValue(teamId: string, value: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", claimValuesPath(teamId), { value });
  }
}

function claimValuesPath(teamId: string): string {
  return `/api/teams/${encodeURIComponent(teamId)}/claim-values`;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function claimValueOf(answer: Record<string, unknown>): ClaimValue {
  return { value: textOf(answer.value), role: answer.role === "admin" ? "admin" : "member" };
}

/** The settings from the server's answer; a missing or unknown value reads as its default. */
function settingsOf(answer: Record<string, unknown>): SingleSignOnSettings {
  const { people_not_connected: peopleNotConnected, sso_session_hours: sessionHours } = answer;
  const wireKeysSetByEnvironment = Array.isArray(answer.set_by_environment)
    ? (answer.set_by_environment as unknown[])
    : [];
  return {
    problem: textOf(answer.problem) || null,
    issuer: textOf(answer.issuer),
    clientId: textOf(answer.client_id),
    isClientSecretSet: answer.client_secret_set === true,
    buttonName: textOf(answer.button_name),
    createsAccounts: answer.sso_creates_accounts === true,
    requiredClaim: textOf(answer.required_claim),
    requiredClaimValue: textOf(answer.required_claim_value),
    groupsClaim: textOf(answer.sso_groups_claim),
    sessionHours: typeof sessionHours === "number" ? sessionHours : 24,
    isPasswordSignInOn: answer.password_sign_in !== false,
    peopleNotConnected: typeof peopleNotConnected === "number" ? peopleNotConnected : null,
    redirectAddress: textOf(answer.redirect_address) || null,
    fieldsSetByEnvironment: singleSignOnFields.filter((field) =>
      wireKeysSetByEnvironment.includes(singleSignOnFieldWireKeys[field]),
    ),
  };
}
