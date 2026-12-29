// The signed-in person's own API tokens (AP-01.1, AP-01.2, AP-01.7) for /settings/tokens, and a team's for
// its owners and admins. Only the answer to making one has the token itself. Every failure is an `AuthRequestError` (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** What a token may do. */
export const apiTokenScopes = ["read", "read_write"] as const;

export type ApiTokenScope = (typeof apiTokenScopes)[number];

/** After how many days a token may stop working (AP-01.1). */
export const apiTokenLifetimesInDays = [30, 90, 365, 730] as const;

export type ApiTokenLifetimeInDays = (typeof apiTokenLifetimesInDays)[number];

/** A stored token, which is known by its last characters only. The times are RFC 3339 text. */
export type ApiToken = {
  id: string;
  name: string;
  /** The team whose diagrams it opens; null for the person's own. */
  teamId: string | null;
  scope: ApiTokenScope;
  lastCharacters: string;
  createdAt: string;
  /** An expired token stays in the list for 30 days. */
  expiresAt: string;
  /** Exact to 5 minutes; null for never. */
  lastUsedAt: string | null;
};

/** A token that opens a team, with the person it acts for. */
export type TeamApiToken = ApiToken & { person: { id: string; name: string } };

/** What makes a token; an account without a password leaves it out (TM-08.9). */
export type NewApiToken = {
  name: string;
  teamId: string | null;
  scope: ApiTokenScope;
  lifetimeInDays: ApiTokenLifetimeInDays;
  currentPassword?: string;
};

/** A token just made: its whole text, this once, and what is stored of it. */
export type IssuedApiToken = { text: string; stored: ApiToken };

type ApiTokenAnswer = {
  id: string;
  name: string;
  team_id: string | null;
  scope: ApiTokenScope;
  last_characters: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
};

type TeamApiTokenAnswer = ApiTokenAnswer & { person: { id: string; name: string } };

const ownTokensPath = "/api/account/tokens";
const teamTokensPath = (teamId: string) => `/api/teams/${encodeURIComponent(teamId)}/tokens`;

/** The endpoints of one's own tokens and of a team's, on a `fetch` that tests can replace. */
export class ApiTokensClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/account/tokens`: the newest first. */
  async listOwnTokens(): Promise<ApiToken[]> {
    return (await this.#readList<ApiTokenAnswer>(ownTokensPath)).map(apiTokenOf);
  }

  /**
   * `GET /api/teams/{team_id}/tokens`: the newest first; 403 `forbidden` for a member, 404 `not_found` for
   * a team the person is not in.
   */
  async listTeamTokens(teamId: string): Promise<TeamApiToken[]> {
    const answers = await this.#readList<TeamApiTokenAnswer>(teamTokensPath(teamId));
    return answers.map((answer) => ({
      ...apiTokenOf(answer),
      person: { id: answer.person.id, name: answer.person.name },
    }));
  }

  /**
   * `POST /api/account/tokens`: 422 `invalid_fields` or `wrong_password`, 403 `sign_in_again`, 404
   * `not_found` for a team the person is not in.
   */
  async makeToken(newToken: NewApiToken): Promise<IssuedApiToken> {
    const answer = await this.#requester.send<ApiTokenAnswer & { token?: unknown }>(
      "POST",
      ownTokensPath,
      {
        name: newToken.name,
        team_id: newToken.teamId,
        scope: newToken.scope,
        expires_in_days: newToken.lifetimeInDays,
        current_password: newToken.currentPassword,
      },
    );
    if (typeof answer.token !== "string") {
      throw this.#unexpectedAnswer();
    }
    return { text: answer.token, stored: apiTokenOf(answer) };
  }

  /** `DELETE /api/account/tokens/{token_id}`: 404 `not_found` for one that is gone. */
  async revokeOwnToken(tokenId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer(
      "DELETE",
      `${ownTokensPath}/${encodeURIComponent(tokenId)}`,
    );
  }

  /** `DELETE /api/teams/{team_id}/tokens/{token_id}`: 403 `forbidden`, 404 `not_found`. */
  async revokeTeamToken(teamId: string, tokenId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer(
      "DELETE",
      `${teamTokensPath(teamId)}/${encodeURIComponent(tokenId)}`,
    );
  }

  async #readList<Answer>(path: string): Promise<Answer[]> {
    const answer = await this.#requester.send<unknown>("GET", path);
    if (!Array.isArray(answer)) {
      throw this.#unexpectedAnswer();
    }
    return answer as Answer[];
  }

  #unexpectedAnswer(): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status: 200,
    });
  }
}

function apiTokenOf(answer: ApiTokenAnswer): ApiToken {
  return {
    id: answer.id,
    name: answer.name,
    teamId: answer.team_id,
    scope: answer.scope,
    lastCharacters: answer.last_characters,
    createdAt: answer.created_at,
    expiresAt: answer.expires_at,
    lastUsedAt: answer.last_used_at,
  };
}
