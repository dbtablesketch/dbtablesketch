// The list on /settings/tokens (AP-01.8): one's tokens, whether the API is on, and revoking a token. The
// requests come in as functions, so the page on the server and the design preview share it.
import { isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
import type { ApiAccess } from "#lib/server-api/account-client.ts";
import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";
import type { Team } from "#lib/server-api/teams-client.ts";

import { ApiTokenRevocation } from "./api-token-revocation.svelte.ts";

export type ApiTokensView =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; tokens: ApiToken[]; teams: Team[]; apiAccess: ApiAccess };

export type ApiTokensPorts = {
  listTokens(): Promise<ApiToken[]>;
  /** The person's teams, each a place a token can open. */
  listTeams(): Promise<Team[]>;
  /** Whether the admin has the API for programs on (AP-10.8), and the server's public address. */
  readApiAccess(): Promise<ApiAccess>;
  revokeToken(tokenId: string): Promise<void>;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

export class ApiTokensState {
  view = $state.raw<ApiTokensView>({ kind: "loading" });
  readonly teams = $derived(this.view.kind === "ready" ? this.view.teams : []);

  readonly revocation: ApiTokenRevocation<ApiToken>;
  readonly #ports: ApiTokensPorts;
  readonly #unexpectedAnswer: string;
  readonly #now: () => number;

  constructor(ports: ApiTokensPorts, unexpectedAnswer: string, now: () => number = Date.now) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
    this.#now = now;
    this.revocation = new ApiTokenRevocation(
      {
        revokeToken: (tokenId) => ports.revokeToken(tokenId),
        onRevoked: ({ id }) =>
          this.#changeTokens((tokens) => tokens.filter((token) => token.id !== id)),
        endPage: (error) => this.#endPage(error),
      },
      unexpectedAnswer,
    );
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      const [tokens, teams, apiAccess] = await Promise.all([
        this.#ports.listTokens(),
        this.#ports.listTeams(),
        this.#ports.readApiAccess(),
      ]);
      this.view = { kind: "ready", tokens, teams, apiAccess };
    } catch (error) {
      if (!this.#endPage(error)) {
        this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      }
    }
  }

  /** Lists a token just made, the newest first as the server does. */
  add(token: ApiToken): void {
    this.revocation.revokedName = null;
    this.#changeTokens((tokens) => [token, ...tokens]);
  }

  /** Whether the token has stopped working by itself. */
  isExpired(token: ApiToken): boolean {
    return Date.parse(token.expiresAt) <= this.#now();
  }

  /** The name of the place whose diagrams the token opens. */
  placeNameOf(token: ApiToken): string {
    if (token.teamId === null) {
      return apiTokenMessages.personal;
    }
    return this.teams.find(({ id }) => id === token.teamId)?.name ?? apiTokenMessages.unknownTeam;
  }

  #endPage(error: unknown): boolean {
    if (isSignedOut(error)) {
      this.#ports.onSignedOut();
      return true;
    }
    return false;
  }

  #changeTokens(change: (tokens: ApiToken[]) => ApiToken[]): void {
    if (this.view.kind === "ready") {
      this.view = { ...this.view, tokens: change(this.view.tokens) };
    }
  }
}
