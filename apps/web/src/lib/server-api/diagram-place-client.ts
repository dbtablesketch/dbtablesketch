// The server's endpoints for moving a diagram to another place (DM-06.4, DM-06.5): what a move would
// do, and the move. A place is a team's id, or null for the person's own. Every failure is an
// `AuthRequestError` (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "./server-api-request.ts";

/** What a move would do, for the person to read before it (DM-06.5). */
export type MoveOutlook = {
  /** How many people beside the mover could not open the diagram any more. */
  losingAccessCount: number;
  /** Whether the diagram has a public link, which stays. */
  isPublic: boolean;
};

type MoveOutlookBody = { losing_access_count?: unknown; is_public?: unknown };

/** The endpoints of a diagram's place, on a `fetch` that tests can replace. */
export class DiagramPlaceClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** Refuses as the move does: 403 `forbidden`, 404 `not_found` for the diagram or the team. */
  async readMoveOutlook(diagramId: string, teamId: string | null): Promise<MoveOutlook> {
    const query = teamId === null ? "" : `?team_id=${encodeURIComponent(teamId)}`;
    const answer = await this.#requester.send<MoveOutlookBody | null>(
      "GET",
      `${placePath(diagramId)}${query}`,
    );
    const { losing_access_count: losingAccessCount, is_public: isPublic } = answer ?? {};
    // A number that is not known is never read as nobody.
    if (typeof losingAccessCount !== "number" || typeof isPublic !== "boolean") {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return { losingAccessCount, isPublic };
  }

  /** Moves the diagram; also when it is there already. */
  async moveDiagram(diagramId: string, teamId: string | null): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", placePath(diagramId), { team_id: teamId });
  }
}

function placePath(diagramId: string): string {
  return `/api/diagrams/${encodeURIComponent(diagramId)}/place`;
}
