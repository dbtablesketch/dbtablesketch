// The sample accounts of the design preview (SV-10), kept in the page: its buttons work, but nothing is
// asked of a server and nothing outlives a reload. Ada looks at the page.
import {
  nameOf,
  type UserChange,
  type UsersPorts,
} from "#lib/features/users/users-state.svelte.ts";
import type { ListedUser } from "#lib/server-api/users-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

export type PreviewUsersView =
  | "few"
  | "many"
  | "failed"
  | "more-failed"
  | "suspend"
  | "unsuspend"
  | "make-admin"
  | "remove-admin"
  | "suspend-self"
  | "remove-self"
  | "refused";

const day = 24 * 60 * 60 * 1000;
const daysAgo = (count: number) => new Date(Date.now() - count * day).toISOString();

const ada: ListedUser = {
  id: "ada",
  name: "Ada Admin",
  email: "ada@example.com",
  role: "admin",
  isSuspended: false,
  createdAt: daysAgo(200),
  lastSignInAt: daysAgo(0),
};
const bea: ListedUser = {
  id: "bea",
  name: "Bea Member",
  email: "bea@example.com",
  role: "member",
  isSuspended: false,
  createdAt: daysAgo(120),
  lastSignInAt: daysAgo(3),
};
const cleo: ListedUser = {
  id: "cleo",
  name: "Cleo Example",
  email: "cleo@example.com",
  role: "admin",
  isSuspended: false,
  createdAt: daysAgo(90),
  lastSignInAt: daysAgo(1),
};
const gustav: ListedUser = {
  id: "gustav",
  name: "Gustav Guest",
  email: "gustav.guest.with.a.long.address@accounts.example.com",
  role: "member",
  isSuspended: true,
  createdAt: daysAgo(60),
  lastSignInAt: daysAgo(40),
};
const withoutName: ListedUser = {
  id: "without-name",
  name: "",
  email: "operator@example.com",
  role: "member",
  isSuspended: false,
  createdAt: daysAgo(210),
  lastSignInAt: null,
};

const manyCount = 500;
const pageLength = 50;

const people = (count: number): ListedUser[] =>
  Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(3, "0");
    return {
      id: `person-${number}`,
      name: `Person ${number}`,
      email: `person${number}@example.com`,
      role: "member",
      isSuspended: index % 9 === 4,
      createdAt: daysAgo(100 - (index % 100)),
      lastSignInAt: index % 7 === 0 ? null : daysAgo(index % 30),
    };
  });

/** Ada is the last admin only among the few. */
function accountsOf(viewName: PreviewUsersView): ListedUser[] {
  if (viewName === "few") {
    return [withoutName, ada, bea, gustav];
  }
  const everybody = [withoutName, ada, bea, cleo, gustav];
  return viewName === "many" || viewName === "more-failed"
    ? [...everybody, ...people(manyCount - everybody.length)]
    : everybody;
}

/** The question a state opens with. */
export function previewQuestionOf(
  viewName: PreviewUsersView,
): { user: ListedUser; change: UserChange } | null {
  switch (viewName) {
    case "suspend":
    case "refused":
      return { user: bea, change: "suspend" };
    case "unsuspend":
      return { user: gustav, change: "unsuspend" };
    case "make-admin":
      return { user: bea, change: "make-admin" };
    case "remove-admin":
      return { user: cleo, change: "remove-admin" };
    case "suspend-self":
      return { user: ada, change: "suspend" };
    case "remove-self":
      return { user: ada, change: "remove-admin" };
    default:
      return null;
  }
}

const refusal = (code: string, message: string, status: number) =>
  new AuthRequestError({ code, message, status });
const serverFailure = () => refusal("internal", "Something went wrong on the server.", 500);
const accountGone = () => refusal("not_found", "There is no such account.", 404);

/** The requests of the page on the sample accounts, as the server would answer them. */
export function previewUsersPorts(viewName: PreviewUsersView): UsersPorts {
  let accounts = accountsOf(viewName);
  let hasMoreFailed = false;

  const change = (userId: string, changes: Partial<ListedUser>) => {
    if (viewName === "refused") {
      // Another admin deleted the account meanwhile.
      accounts = accounts.filter(({ id }) => id !== userId);
    }
    if (!accounts.some(({ id }) => id === userId)) {
      throw accountGone();
    }
    accounts = accounts.map((user) => (user.id === userId ? { ...user, ...changes } : user));
  };

  return {
    ownUserId: ada.id,
    readPage: async (searchedText, cursor) => {
      if (viewName === "failed") {
        throw serverFailure();
      }
      if (viewName === "more-failed" && cursor !== null && !hasMoreFailed) {
        hasMoreFailed = true;
        throw serverFailure();
      }
      const start = Number(cursor ?? 0);
      const end = start + pageLength;
      const matches = accounts.filter((user) =>
        `${nameOf(user)}\n${user.email}`.toLowerCase().includes(searchedText.toLowerCase()),
      );
      const admins = accounts.filter((user) => user.role === "admin" && !user.isSuspended);
      return {
        users: matches.slice(start, end),
        nextCursor: end < matches.length ? String(end) : null,
        lastAdminId: admins.length === 1 ? admins[0]!.id : null,
      };
    },
    setSuspended: async (userId, isSuspended) => change(userId, { isSuspended }),
    setRole: async (userId, role) => change(userId, { role }),
    onSignedOut: () => {},
    onAdminLost: () => {},
  };
}
