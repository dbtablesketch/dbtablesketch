// The audit log's endpoints (SV-12.5 to SV-12.8): the instance's log for its admin and a team's for the
// team's owners and admins. Every failure is an `AuthRequestError` (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** Whose log it is. */
export type AuditLogName = { kind: "instance" } | { kind: "team"; teamId: string };

/** A person of an event; without a name once their account is deleted. */
export type AuditPerson = { id: string; name: string | null };

/** A value before and after, null where there was or is none. */
export type AuditChange = { old: unknown; new: unknown };

/** What changed, as the server stored it. A later version of the server can tell more. */
export type AuditDetails = {
  name?: AuditChange;
  role?: AuditChange;
  level?: AuditChange;
  visibility?: AuditChange;
  /** Which way a diagram was moved: `into` the team or `out_of` it. */
  direction?: string;
  value?: AuditChange;
  group?: { id: string; name: string };
  /** How an account was used or made, or `provider` for a membership that follows the sign-in provider. */
  way?: string;
  /** The value at the sign-in provider whose people a team takes. */
  claim_value?: string;
  /** The API token that was made or revoked. The person it acts for is the event's `concernedPerson`. */
  api_token?: { name: string; scope: string; expires_at: string };
  /** The name of the provider of a person's own AI key. */
  ai_provider?: string;
  /** Why a sign-in failed, when it was not for a wrong password. */
  failure?: string;
  format?: string;
};

export type AuditEvent = {
  id: string;
  /** RFC 3339 text. */
  at: string;
  /** Such as `member_joined`; a later version of the server has more. */
  kind: string;
  /** Who did it; null for the operator of the server and for whoever failed to sign in. */
  person: AuditPerson | null;
  subject: {
    /** `team`, `user`, `group`, `invitation`, `diagram`, `api_token`, `setting` or `instance`. */
    type: string;
    /** Its id, or a setting's key. */
    id: string;
    /** The name it has now, for a pending invitation its email. */
    name: string | null;
    isDeleted: boolean;
  };
  details: AuditDetails;
  /** Whom an event about something else concerns, whose level on a diagram changed for example. */
  concernedPerson: AuditPerson | null;
  /** The email of a pending invitation to a diagram. */
  invitedEmail: string | null;
  /** Only ever there in the instance's log. */
  clientAddress: string | null;
};

/** Which events to read; a missing field leaves nothing out. */
export type AuditFilter = {
  personId?: string;
  kind?: string;
  /** The first moment, as RFC 3339 text. */
  from?: string;
  /** The first moment that is not in it any more. */
  to?: string;
};

export type AuditPage = {
  /** The newest first, 50 at most. */
  events: AuditEvent[];
  /** What the next page is read with, null on the last one. */
  nextCursor: string | null;
};

/** Somebody the log names, to filter by. */
export type AuditPersonChoice = { id: string; name: string };

export type AuditExportFormat = "csv" | "json";

/** The endpoints of the audit log, on a `fetch` that tests can replace. */
export class AuditClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET .../audit`: 403 `forbidden` to who may not read it, 404 `not_found` for an unknown team. */
  async readPage(
    log: AuditLogName,
    filter: AuditFilter,
    cursor: string | null,
  ): Promise<AuditPage> {
    const search = searchOf(filter, { cursor: cursor ?? undefined });
    const answer = await this.#requester.send<Partial<AuditPageBody> | null>(
      "GET",
      `${logPath(log)}${search}`,
    );
    if (!Array.isArray(answer?.events)) {
      throw this.#unexpectedAnswer();
    }
    return { events: answer.events.map(auditEventOf), nextCursor: answer.next_cursor ?? null };
  }

  /** `GET .../audit/people`: at most 20 people the log names, by name. */
  async findPeople(log: AuditLogName, searchedName: string): Promise<AuditPersonChoice[]> {
    const search = new URLSearchParams({ search: searchedName });
    const people = await this.#requester.send<AuditPersonChoice[]>(
      "GET",
      `${logPath(log)}/people?${search}`,
    );
    if (!Array.isArray(people)) {
      throw this.#unexpectedAnswer();
    }
    return people;
  }

  #unexpectedAnswer(): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status: 200,
    });
  }
}

/** The address of the file with these events (SV-12.8), for a link that downloads it. */
export function auditExportAddress(
  log: AuditLogName,
  filter: AuditFilter,
  format: AuditExportFormat,
): string {
  return `${logPath(log)}/export${searchOf(filter, { format })}`;
}

function logPath(log: AuditLogName): string {
  return log.kind === "instance"
    ? "/api/instance/audit"
    : `/api/teams/${encodeURIComponent(log.teamId)}/audit`;
}

function searchOf(filter: AuditFilter, others: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  const { personId, kind, from, to } = filter;
  for (const [name, value] of Object.entries({ person_id: personId, kind, from, to, ...others })) {
    if (value !== undefined) {
      search.set(name, value);
    }
  }
  return search.size === 0 ? "" : `?${search}`;
}

type AuditEventBody = {
  id: string;
  at: string;
  kind: string;
  person: AuditPerson | null;
  subject: { type: string; id: string; name: string | null; is_deleted: boolean };
  details: AuditDetails | null;
  concerned_person: AuditPerson | null;
  invited_email: string | null;
  client_address?: string;
};

type AuditPageBody = { events: AuditEventBody[]; next_cursor: string | null };

function auditEventOf(body: AuditEventBody): AuditEvent {
  const { type, id, name, is_deleted: isDeleted } = body.subject;
  return {
    id: body.id,
    at: body.at,
    kind: body.kind,
    person: body.person,
    subject: { type, id, name, isDeleted },
    details: body.details ?? {},
    concernedPerson: body.concerned_person,
    invitedEmail: body.invited_email,
    clientAddress: body.client_address ?? null,
  };
}
