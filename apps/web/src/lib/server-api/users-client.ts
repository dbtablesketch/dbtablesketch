// The instance's accounts for its admin (SV-10.1, SV-10.3, SV-10.4). Every failure is an
// `AuthRequestError` (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** What an account may do on the instance. */
export type InstanceRole = "admin" | "member";

/** An account as the list tells it. */
export type ListedUser = {
  id: string;
  /** Empty for an account from before names were asked for. */
  name: string;
  email: string;
  role: InstanceRole;
  isSuspended: boolean;
  /** RFC 3339 text. */
  createdAt: string;
  /** RFC 3339 text, null when it was never stored. */
  lastSignInAt: string | null;
};

export type UserPage = {
  /** By name, 50 at most. */
  users: ListedUser[];
  /** What the next page is read with, null on the last one. */
  nextCursor: string | null;
  /** The last admin who is not suspended, on the page or not; null while there is another. */
  lastAdminId: string | null;
};

/** The endpoints of the accounts, on a `fetch` that tests can replace. */
export class UsersClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/users`: the accounts whose name or email has the text, all without one. */
  async readPage(searchedText: string, cursor: string | null): Promise<UserPage> {
    const search = new URLSearchParams();
    if (searchedText !== "") {
      search.set("search", searchedText);
    }
    if (cursor !== null) {
      search.set("cursor", cursor);
    }
    const answer = await this.#requester.send<Partial<UserPageBody> | null>(
      "GET",
      `/api/instance/users${search.size === 0 ? "" : `?${search}`}`,
    );
    if (!Array.isArray(answer?.users)) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return {
      users: answer.users.map(listedUserOf),
      nextCursor: answer.next_cursor ?? null,
      lastAdminId: answer.last_admin_id ?? null,
    };
  }

  /** `PUT` and `DELETE .../suspension`: 409 `last_admin`, 404 `not_found`. */
  async setSuspended(userId: string, isSuspended: boolean): Promise<void> {
    await this.#requester.sendWithoutAnswer(
      isSuspended ? "PUT" : "DELETE",
      `${userPath(userId)}/suspension`,
    );
  }

  /** `PUT .../role`: 409 `last_admin`, 404 `not_found`. */
  async setRole(userId: string, role: InstanceRole): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", `${userPath(userId)}/role`, { role });
  }
}

const userPath = (userId: string) => `/api/instance/users/${encodeURIComponent(userId)}`;

type ListedUserBody = {
  id: string;
  name: string;
  email: string;
  role: InstanceRole;
  suspended: boolean;
  created_at: string;
  last_sign_in_at: string | null;
};

type UserPageBody = {
  users: ListedUserBody[];
  next_cursor: string | null;
  last_admin_id: string | null;
};

function listedUserOf(body: ListedUserBody): ListedUser {
  return {
    id: body.id,
    name: body.name,
    email: body.email,
    role: body.role,
    isSuspended: body.suspended,
    createdAt: body.created_at,
    lastSignInAt: body.last_sign_in_at,
  };
}
