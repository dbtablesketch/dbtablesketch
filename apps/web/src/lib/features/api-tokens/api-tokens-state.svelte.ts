// The list on /settings/tokens (AP-01.8): one's tokens, whether the API is on, and revoking a token. The
// requests come in as functions, so the page on the server and the design preview share it.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";
import type { Team } from "#lib/server-api/teams-client.ts";

export type ApiTokensView =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; tokens: ApiToken[]; teams: Team[]; isApiOpen: boolean };

export type ApiTokensPorts = {
  listTokens(): Promise<ApiToken[]>;
  /** The person's teams, each a place a token can open. */
  listTeams(): Promise<Team[]>;
  /** Whether the admin has the API for programs on (AP-10.8). */
  readIsApiOpen(): Promise<boolean>;
  revokeToken(tokenId: string): Promise<void>;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

export class ApiTokensState {
  view = $state.raw<ApiTokensView>({ kind: "loading" });
  /** The token the page asks about; null while it asks nothing. */
  tokenToRevoke = $state.raw<ApiToken | null>(null);
  isRevoking = $state(false);
  revokeProblem = $state<string | null>(null);
  /** The name of the token revoked last, to say so. */
  revokedName = $state<string | null>(null);

  readonly teams = $derived(this.view.kind === "ready" ? this.view.teams : []);

  readonly #ports: ApiTokensPorts;
  readonly #unexpectedAnswer: string;
  readonly #now: () => number;

  constructor(ports: ApiTokensPorts, unexpectedAnswer: string, now: () => number = Date.now) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
    this.#now = now;
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      const [tokens, teams, isApiOpen] = await Promise.all([
        this.#ports.listTokens(),
        this.#ports.listTeams(),
        this.#ports.readIsApiOpen(),
      ]);
      this.view = { kind: "ready", tokens, teams, isApiOpen };
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
    }
  }

  /** Lists a token just made, the newest first as the server does. */
  add(token: ApiToken): void {
    this.revokedName = null;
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

  askToRevoke(token: ApiToken): void {
    this.revokeProblem = null;
    this.revokedName = null;
    this.tokenToRevoke = token;
  }

  /** Closes the question, but not while the server answers. */
  cancelRevoking(): void {
    if (!this.isRevoking) {
      this.tokenToRevoke = null;
    }
  }

  async revoke(): Promise<void> {
    const token = this.tokenToRevoke;
    if (token === null || this.isRevoking) {
      return;
    }
    this.isRevoking = true;
    this.revokeProblem = null;
    try {
      await this.#ports.revokeToken(token.id);
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      // One that is gone already, such as from another tab, is as good as revoked.
      if (!isRefusal(error, "not_found")) {
        this.revokeProblem = problemMessageOf(error, this.#unexpectedAnswer);
        return;
      }
    } finally {
      this.isRevoking = false;
    }
    this.#changeTokens((tokens) => tokens.filter(({ id }) => id !== token.id));
    this.revokedName = token.name;
    this.tokenToRevoke = null;
  }

  #changeTokens(change: (tokens: ApiToken[]) => ApiToken[]): void {
    if (this.view.kind === "ready") {
      this.view = { ...this.view, tokens: change(this.view.tokens) };
    }
  }
}
