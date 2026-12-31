// The proposals of one diagram (PR-02, PR-04, PR-06): the six requests of
// crates/dbtablesketch-server/src/features/proposals/routes.rs. Every answer is checked field by field.
// Every failure is an `AuthRequestError` (server-api-request.ts); two of them have a type of their own,
// for what only their answer says.
import type { RequestPayload } from "@dbtablesketch/core-protocol";

import type {
  Proposal,
  ProposalListName,
  ProposalParticipant,
  ProposalState,
} from "#lib/features/proposals/proposal.ts";
import {
  bodyOf,
  listIn,
  numberIn,
  optionalTextIn,
  readAnswer,
  textIn,
  WrongShapeError,
  type Body,
} from "#lib/server-api/answer-fields.ts";
import { photoOf } from "#lib/server-api/person-photo.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  type ApiMethod,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

export type ProposalListPage = {
  /** The newest first, 50 at most. */
  proposals: Proposal[];
  /** What the next page is read with, null on the last one. */
  nextAfter: string | null;
  /** How many proposals of the diagram are open, whichever list this is. */
  openCount: number;
};

/** What `patch.review` of the core takes, as the server stored it. */
export type ProposalPatch = Required<Pick<RequestPayload<"patch.review">, "ops" | "first_changes">>;

export type ProposalWithPatch = { proposal: Proposal; patch: ProposalPatch };

export type ProposalApplication = {
  /** A new UUID v7, by which the tab knows its own batch. */
  batchId: string;
  /** The `digest` of the review that the person saw. */
  digest: string;
};

export type AppliedProposal = {
  /** The diagram's revision with the changes. */
  revision: number;
  /** The version from just before them. */
  versionId: string;
};

/** How a proposal was closed, which its 409 says without the reason of a decline. */
export type ProposalClosing = Pick<Proposal, "closedAt" | "closedBy"> & {
  state: Exclude<ProposalState, "open">;
};

/** 409 `proposal_closed`: somebody decided before, or it is expired (PR-04.7). */
export class ProposalClosedError extends AuthRequestError {
  readonly closing: ProposalClosing;

  constructor(error: AuthRequestError, closing: ProposalClosing) {
    super(error);
    this.name = "ProposalClosedError";
    this.closing = closing;
  }
}

/** 409 `proposal_does_not_fit`: the diagram has changed too much for it (PR-05.2). */
export class ProposalDoesNotFitError extends AuthRequestError {
  /** The place of the operation that does not run, null when no single one is at fault. */
  readonly operationIndex: number | null;

  constructor(error: AuthRequestError, operationIndex: number | null) {
    super(error);
    this.name = "ProposalDoesNotFitError";
    this.operationIndex = operationIndex;
  }
}

/** The requests about one diagram's proposals. A proposal that is not there answers 404 `not_found`. */
export interface ProposalRequests {
  /** `after` is the `nextAfter` of the page before, null for the first one. */
  listProposals(listName: ProposalListName, after: string | null): Promise<ProposalListPage>;
  readProposal(proposalId: string): Promise<ProposalWithPatch>;
  /** Throws a `ProposalClosedError` for one that is not open any more. */
  declineProposal(proposalId: string, reason: string | null): Promise<Proposal>;
  /** One that is open stays as it is; 409 `too_many_proposals` with 100 open ones. */
  reopenProposal(proposalId: string): Promise<Proposal>;
  deleteProposal(proposalId: string): Promise<void>;
  /**
   * Throws a `ProposalClosedError` or a `ProposalDoesNotFitError`; 409 `review_outdated` and
   * `no_changes`, 413 `diagram_too_large`, 503 `busy`. Nothing is stored after any of them.
   */
  applyProposal(proposalId: string, application: ProposalApplication): Promise<AppliedProposal>;
}

/** The requests to the server, on a `fetch` that tests can replace. */
export class ProposalsClient implements ProposalRequests {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;
  readonly #proposalsPath: string;

  constructor(diagramId: string, messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#proposalsPath = `/api/diagrams/${encodeURIComponent(diagramId)}/proposals`;
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  async listProposals(listName: ProposalListName, after: string | null): Promise<ProposalListPage> {
    const search = new URLSearchParams({ state: listName });
    if (after !== null) {
      search.set("after", after);
    }
    return this.#ask("GET", `${this.#proposalsPath}?${search}`, listPageOf);
  }

  async readProposal(proposalId: string): Promise<ProposalWithPatch> {
    return this.#ask("GET", this.#pathOf(proposalId), proposalWithPatchOf);
  }

  async declineProposal(proposalId: string, reason: string | null): Promise<Proposal> {
    return this.#decide(`${this.#pathOf(proposalId)}/decline`, proposalOf, { reason });
  }

  async reopenProposal(proposalId: string): Promise<Proposal> {
    return this.#decide(`${this.#pathOf(proposalId)}/reopen`, proposalOf);
  }

  async deleteProposal(proposalId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", this.#pathOf(proposalId));
  }

  async applyProposal(
    proposalId: string,
    { batchId, digest }: ProposalApplication,
  ): Promise<AppliedProposal> {
    return this.#decide(`${this.#pathOf(proposalId)}/apply`, appliedProposalOf, {
      batch_id: batchId,
      digest,
    });
  }

  #pathOf(proposalId: string): string {
    return `${this.#proposalsPath}/${encodeURIComponent(proposalId)}`;
  }

  async #decide<Answer>(
    path: string,
    answerOf: (body: Body) => Answer,
    body?: Body,
  ): Promise<Answer> {
    try {
      return await this.#ask("POST", path, answerOf, body);
    } catch (error) {
      throw error instanceof AuthRequestError ? this.#typedError(error) : error;
    }
  }

  async #ask<Answer>(
    method: ApiMethod,
    path: string,
    answerOf: (body: Body) => Answer,
    body?: Body,
  ): Promise<Answer> {
    const answer = await this.#requester.send<unknown>(method, path, body);
    return readAnswer(answer, answerOf, this.#messages);
  }

  #typedError(error: AuthRequestError): AuthRequestError {
    switch (error.code) {
      case "proposal_closed":
        return new ProposalClosedError(error, readAnswer(error.details, closingOf, this.#messages));
      case "proposal_does_not_fit": {
        const { op_index: operationIndex } = error.details;
        return new ProposalDoesNotFitError(
          error,
          typeof operationIndex === "number" ? operationIndex : null,
        );
      }
      default:
        return error;
    }
  }
}

const participantOf = (body: Body): ProposalParticipant => ({
  id: textIn(body, "id"),
  name: textIn(body, "name"),
  ...photoOf(body.avatar_id === undefined ? null : optionalTextIn(body, "avatar_id")),
});

const participantIn = (body: Body, field: string): ProposalParticipant | null =>
  body[field] === null ? null : participantOf(bodyOf(body[field]));

function stateIn(body: Body): ProposalState {
  const state = textIn(body, "state");
  if (state !== "open" && state !== "applied" && state !== "declined" && state !== "expired") {
    throw new WrongShapeError("state");
  }
  return state;
}

function sentThroughIn(body: Body): Proposal["sentThrough"] {
  const sentThrough = textIn(body, "sent_through");
  if (sentThrough !== "api" && sentThrough !== "mcp") {
    throw new WrongShapeError("sent_through");
  }
  return sentThrough;
}

const proposalOf = (body: Body): Proposal => ({
  id: textIn(body, "id"),
  title: textIn(body, "title"),
  message: optionalTextIn(body, "message"),
  state: stateIn(body),
  sentBy: participantIn(body, "sent_by"),
  sentThrough: sentThroughIn(body),
  createdAt: textIn(body, "created_at"),
  expiresAt: textIn(body, "expires_at"),
  closedAt: optionalTextIn(body, "closed_at"),
  closedBy: participantIn(body, "closed_by"),
  declineReason: optionalTextIn(body, "decline_reason"),
  appliedVersionId: optionalTextIn(body, "applied_version_id"),
});

const listPageOf = (body: Body): ProposalListPage => ({
  proposals: listIn(body, "proposals", proposalOf),
  nextAfter: optionalTextIn(body, "next_after"),
  openCount: numberIn(body, "open_count"),
});

/** The core checks the patch itself, so only its outer shape is looked at here. */
const proposalWithPatchOf = (body: Body): ProposalWithPatch => ({
  proposal: proposalOf(body),
  patch: {
    ops: listIn(body, "ops", (operation) => operation) as unknown as ProposalPatch["ops"],
    first_changes: bodyOf(body.first_changes) as unknown as ProposalPatch["first_changes"],
  },
});

const appliedProposalOf = (body: Body): AppliedProposal => ({
  revision: numberIn(body, "revision"),
  versionId: textIn(body, "version_id"),
});

function closingOf(body: Body): ProposalClosing {
  const state = stateIn(body);
  if (state === "open") {
    throw new WrongShapeError("state");
  }
  return {
    state,
    closedAt: optionalTextIn(body, "closed_at"),
    closedBy: participantIn(body, "closed_by"),
  };
}
