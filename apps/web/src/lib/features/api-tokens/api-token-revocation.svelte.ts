// Asking before a token is revoked, and revoking it (AP-01.7, AP-01.8). The list of one's own tokens and a
// team's list both have it.
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";

export type ApiTokenRevocationPorts<Token extends ApiToken> = {
  revokeToken(tokenId: string): Promise<void>;
  /** Takes the token off the list. */
  onRevoked(token: Token): void;
  /**
   * Handles a refusal that ends the whole page, such as of a session that ended, and says whether it was
   * one.
   */
  endPage(error: unknown): boolean;
};

export class ApiTokenRevocation<Token extends ApiToken> {
  /** The token the page asks about; null while it asks nothing. */
  token = $state.raw<Token | null>(null);
  isRunning = $state(false);
  problem = $state<string | null>(null);
  /** The name of the token revoked last, to say so. */
  revokedName = $state<string | null>(null);

  readonly #ports: ApiTokenRevocationPorts<Token>;
  readonly #unexpectedAnswer: string;

  constructor(ports: ApiTokenRevocationPorts<Token>, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  ask(token: Token): void {
    this.problem = null;
    this.revokedName = null;
    this.token = token;
  }

  /** Closes the question, but not while the server answers. */
  cancel(): void {
    if (!this.isRunning) {
      this.token = null;
    }
  }

  async revoke(): Promise<void> {
    const { token } = this;
    if (token === null || this.isRunning) {
      return;
    }
    this.isRunning = true;
    this.problem = null;
    try {
      await this.#ports.revokeToken(token.id);
    } catch (error) {
      if (this.#ports.endPage(error)) {
        this.token = null;
        return;
      }
      // One that is gone already, such as from another tab, is as good as revoked.
      if (!isRefusal(error, "not_found")) {
        this.problem = problemMessageOf(error, this.#unexpectedAnswer);
        return;
      }
    } finally {
      this.isRunning = false;
    }
    this.#ports.onRevoked(token);
    this.revokedName = token.name;
    this.token = null;
  }
}
