// The state of /settings/teams (TM-01.1): the person's teams and making a new one. The requests come
// in as functions, so the page on the server and the design preview share it.
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { Team } from "#lib/server-api/teams-client.ts";

import { isSignedOut, problemMessageOf } from "./request-problem.ts";

export type TeamListView =
  { kind: "loading" } | { kind: "failed"; reason: string } | { kind: "ready"; teams: Team[] };

/** What the page asks for and tells. */
export type TeamListPorts = {
  listTeams(): Promise<Team[]>;
  createTeam(name: string): Promise<Team>;
  onCreated(team: Team): void;
  onSignedOut(): void;
};

export class TeamListState {
  view = $state.raw<TeamListView>({ kind: "loading" });
  isCreating = $state(false);
  /** Why the last team was not made: under the name, or above the form. */
  nameError = $state<string | null>(null);
  problem = $state<string | null>(null);

  readonly #ports: TeamListPorts;
  readonly #unexpectedAnswer: string;

  constructor(ports: TeamListPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      this.view = { kind: "ready", teams: await this.#ports.listTeams() };
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
    }
  }

  /** Makes a team; its page opens then. */
  async create(name: string): Promise<void> {
    if (this.isCreating) {
      return;
    }
    this.isCreating = true;
    this.clearProblems();
    try {
      this.#ports.onCreated(await this.#ports.createTeam(name));
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
        return;
      }
      this.nameError =
        error instanceof AuthRequestError ? (error.fields.name?.message ?? null) : null;
      if (this.nameError === null) {
        this.problem = problemMessageOf(error, this.#unexpectedAnswer);
      }
    } finally {
      this.isCreating = false;
    }
  }

  /** Lists a team just made, by name as the server does, on a page that stays open. */
  add(team: Team): void {
    const teams = this.view.kind === "ready" ? this.view.teams : [];
    this.view = {
      kind: "ready",
      teams: [...teams, team].sort((first, second) => first.name.localeCompare(second.name)),
    };
  }

  clearProblems(): void {
    this.nameError = null;
    this.problem = null;
  }
}
