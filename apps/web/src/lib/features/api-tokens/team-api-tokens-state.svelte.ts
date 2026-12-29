// The list on /settings/teams/<team id>/tokens (AP-01.7): the tokens that open the team's diagrams, for its
// owners and admins. The requests come in as functions, so the page on the server and the design preview
// share it.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { TeamApiToken } from "#lib/server-api/api-tokens-client.ts";

import { ApiTokenRevocation } from "./api-token-revocation.svelte.ts";

export type TeamApiTokensView =
  | { kind: "loading" }
  /** No such team, or the person is not in it: the server does not say which (TM-02.1). */
  | { kind: "not-found" }
  /** A member of the team who does not run it, with the server's words. */
  | { kind: "refused"; reason: string }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; tokens: TeamApiToken[] };

export type TeamApiTokensPorts = {
  readTeamName(): Promise<string>;
  listTokens(): Promise<TeamApiToken[]>;
  revokeToken(tokenId: string): Promise<void>;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

export class TeamApiTokensState {
  view = $state.raw<TeamApiTokensView>({ kind: "loading" });
  teamName = $state<string | null>(null);

  readonly revocation: ApiTokenRevocation<TeamApiToken>;
  readonly ownUserId: string;
  readonly #ports: TeamApiTokensPorts;
  readonly #unexpectedAnswer: string;
  readonly #now: () => number;

  constructor(
    ownUserId: string,
    ports: TeamApiTokensPorts,
    unexpectedAnswer: string,
    now: () => number = Date.now,
  ) {
    this.ownUserId = ownUserId;
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
    this.#now = now;
    this.revocation = new ApiTokenRevocation(
      {
        revokeToken: (tokenId) => ports.revokeToken(tokenId),
        onRevoked: (token) => this.#remove(token),
        endPage: (error) => this.#endPage(error),
      },
      unexpectedAnswer,
    );
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      // The name first: a member who may not see the tokens still finds the way back to the team by it.
      this.teamName = await this.#ports.readTeamName();
      this.view = { kind: "ready", tokens: await this.#ports.listTokens() };
    } catch (error) {
      if (isRefusal(error, "not_found")) {
        this.view = { kind: "not-found" };
      } else if (!this.#endPage(error)) {
        this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      }
    }
  }

  /** Whether the token has stopped working by itself. */
  isExpired(token: TeamApiToken): boolean {
    return Date.parse(token.expiresAt) <= this.#now();
  }

  /** Whether the token acts for the person who looks at the list. */
  isOwn(token: TeamApiToken): boolean {
    return token.person.id === this.ownUserId;
  }

  #endPage(error: unknown): boolean {
    if (isSignedOut(error)) {
      this.#ports.onSignedOut();
      return true;
    }
    if (isRefusal(error, "forbidden")) {
      this.view = { kind: "refused", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      return true;
    }
    return false;
  }

  #remove(revokedToken: TeamApiToken): void {
    if (this.view.kind === "ready") {
      this.view = {
        kind: "ready",
        tokens: this.view.tokens.filter(({ id }) => id !== revokedToken.id),
      };
    }
  }
}
