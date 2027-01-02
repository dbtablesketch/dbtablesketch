// Moving a diagram to another place (DM-06.4, DM-06.5): the place chosen, who would lose access
// there, and the move, which waits for that answer. The requests come in as functions, so the
// dashboard, Diagram settings and the design preview share it.
import { isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { DiagramPlaceClient, MoveOutlook } from "#lib/server-api/diagram-place-client.ts";

import type { MoveTarget } from "./move-targets.ts";

export type MoveRequests = Pick<DiagramPlaceClient, "readMoveOutlook" | "moveDiagram">;

/** A diagram to move, and the places it can go to. */
export type AskedMove = {
  readonly diagram: { readonly id: string; readonly name: string };
  readonly targets: readonly MoveTarget[];
};

export type MovePorts = {
  requests: MoveRequests;
  /** The server has moved the diagram. */
  onMoved(asked: AskedMove, target: MoveTarget): void;
  /** The session ended; without it the dialog says so, and unsaved work stays on the page. */
  onSignedOut?(): void;
};

export class MoveDiagramState {
  readonly #ports: MovePorts;
  readonly #unexpectedAnswer: string;
  /** Counts the choices, so an answer about a place chosen before is dropped. */
  #choiceNumber = 0;

  /** The move asked about last; it stays while the dialog fades out. */
  asked = $state.raw<AskedMove | null>(null);
  target = $state.raw<MoveTarget | null>(null);
  /** What the move would do; null until the server said it for the chosen place. */
  outlook = $state.raw<MoveOutlook | null>(null);
  isMoving = $state(false);
  /** Why it cannot be moved there, in the server's words. */
  problem = $state<string | null>(null);
  readonly canMove = $derived(this.outlook !== null && !this.isMoving);

  constructor(ports: MovePorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** Starts with the first place it can go to. */
  async start(asked: AskedMove): Promise<void> {
    this.asked = asked;
    await this.choose(asked.targets[0]?.teamId ?? null);
  }

  /** Chooses the place and asks who loses access. */
  async choose(teamId: string | null): Promise<void> {
    const { asked } = this;
    if (asked === null || this.isMoving) {
      return;
    }
    this.#choiceNumber += 1;
    const choiceNumber = this.#choiceNumber;
    this.target = asked.targets.find((target) => target.teamId === teamId) ?? null;
    this.outlook = null;
    this.problem = null;
    try {
      const outlook = await this.#ports.requests.readMoveOutlook(asked.diagram.id, teamId);
      if (choiceNumber === this.#choiceNumber) {
        this.outlook = outlook;
      }
    } catch (error) {
      if (choiceNumber === this.#choiceNumber) {
        this.#showFailure(error);
      }
    }
  }

  /** Moves the diagram, or says why the server refused; nothing on the page changes then. */
  async move(): Promise<void> {
    const { asked, target } = this;
    if (asked === null || target === null || !this.canMove) {
      return;
    }
    this.isMoving = true;
    this.problem = null;
    try {
      await this.#ports.requests.moveDiagram(asked.diagram.id, target.teamId);
      this.#ports.onMoved(asked, target);
    } catch (error) {
      this.#showFailure(error);
    } finally {
      this.isMoving = false;
    }
  }

  #showFailure(error: unknown): void {
    if (isSignedOut(error) && this.#ports.onSignedOut !== undefined) {
      this.#ports.onSignedOut();
      return;
    }
    this.problem = problemMessageOf(error, this.#unexpectedAnswer);
  }
}
