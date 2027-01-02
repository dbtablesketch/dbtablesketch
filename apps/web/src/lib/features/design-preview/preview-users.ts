// The sample accounts of the design preview (SV-10), kept in the page: its buttons work, but nothing is
// asked of a server and nothing outlives a reload. Ada looks at the page.
import {
  nameOf,
  type UserChange,
  type UsersPorts,
} from "#lib/features/users/users-state.svelte.ts";
import type { InstanceInvitationsPorts } from "#lib/features/users/instance-invitations-state.svelte.ts";
import type { UserDeletionPorts } from "#lib/features/users/user-deletion-state.svelte.ts";
import type { PendingEmailStatus } from "#lib/server-api/invitation-email.ts";
import type { PendingInvitation } from "#lib/server-api/teams-client.ts";
import type { DeletionOutlook, ListedUser, OwnerlessTeam } from "#lib/server-api/users-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { previewPhotoOf } from "./preview-photos.ts";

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
  | "remove-photo"
  | "refused"
  | "invite"
  | "invitation-link"
  | "email"
  | "email-invite"
  | "email-queued"
  | "email-not-sent"
  | "delete"
  | "delete-owners"
  | "delete-refused"
  | "delete-gone";

const day = 24 * 60 * 60 * 1000;
const daysAgo = (count: number) => new Date(Date.now() - count * day).toISOString();

const ada: ListedUser = {
  id: "ada",
  photoAddress: previewPhotoOf("ada"),
  name: "Ada Admin",
  email: "ada@example.com",
  role: "admin",
  isSuspended: false,
  createdAt: daysAgo(200),
  lastSignInAt: daysAgo(0),
};
const bea: ListedUser = {
  id: "bea",
  photoAddress: previewPhotoOf("bea"),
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
    case "remove-photo":
      return { user: bea, change: "remove-photo" };
    case "suspend-self":
      return { user: ada, change: "suspend" };
    case "remove-self":
      return { user: ada, change: "remove-admin" };
    default:
      return null;
  }
}

/** Whose deletion a state opens with. */
export function previewDeletionOf(viewName: PreviewUsersView): ListedUser | null {
  switch (viewName) {
    case "delete":
      return gustav;
    case "delete-owners":
    case "delete-refused":
    case "delete-gone":
      return bea;
    default:
      return null;
  }
}

const refusal = (code: string, message: string, status: number) =>
  new AuthRequestError({ code, message, status });
const serverFailure = () => refusal("internal", "Something went wrong on the server.", 500);
const accountGone = () => refusal("not_found", "There is no such account.", 404);

/** The requests of the page on the sample accounts, as the server would answer them. */
export function previewUsersPorts(viewName: PreviewUsersView): PreviewUsersPorts {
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

  const removeAccount = (userId: string) => {
    accounts = accounts.filter(({ id }) => id !== userId);
  };
  const usersPorts: UsersPorts = {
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
    removePhoto: async (userId) => change(userId, { photoAddress: null }),
    ...leavingPorts,
  };
  return {
    usersPorts,
    invitationsPorts: previewInvitationsPorts(viewName),
    deletionPorts: previewDeletionPorts(viewName, removeAccount),
  };
}

const leavingPorts = { onSignedOut: () => {}, onAdminLost: () => {} };

export type PreviewUsersPorts = {
  usersPorts: UsersPorts;
  invitationsPorts: InstanceInvitationsPorts;
  /** The page reads its lists again itself once an account is gone. */
  deletionPorts: Omit<UserDeletionPorts, "onUserGone">;
};

function previewInvitationsPorts(viewName: PreviewUsersView): InstanceInvitationsPorts {
  const isEmailOn = viewName.startsWith("email");
  // As when one address got too many mails.
  const madeStatus = isEmailOn && viewName !== "email-not-sent" ? "queued" : "not_sent";
  const link = "https://diagrams.example.com/invite#a-sample-link";
  const invitationOf = (
    email: string,
    inviterName: string,
    days: number,
    emailStatus: PendingEmailStatus = null,
  ): PendingInvitation => ({
    id: email.toLowerCase(),
    email,
    role: "member",
    inviterName,
    expiresAt: daysAgo(-days),
    emailStatus,
  });
  let invitations =
    viewName === "few"
      ? []
      : [
          invitationOf("dora@example.com", "Ada Admin", 6),
          invitationOf("emil.with.a.long.address@accounts.example.com", "Cleo Example", 2, "sent"),
          ...(isEmailOn
            ? [
                invitationOf("gina@example.com", "Ada Admin", 7, "queued"),
                invitationOf("hal@example.com", "Ada Admin", 7, "not_sent"),
              ]
            : []),
        ];
  return {
    listInvitations: async () => {
      if (viewName === "failed") {
        throw serverFailure();
      }
      return invitations;
    },
    invite: async (typedEmail) => {
      const email = typedEmail.trim();
      if (!/^[^@\s]+@[^@\s]+$/.test(email)) {
        throw new AuthRequestError({
          code: "invalid_fields",
          message: "Some fields need another value.",
          status: 422,
          fields: { email: { code: "invalid", message: "Enter an email address." } },
        });
      }
      const made = invitationOf(email, "Ada Admin", 7, madeStatus);
      invitations = [...invitations.filter(({ id }) => id !== made.id), made].sort((one, other) =>
        one.id.localeCompare(other.id),
      );
      const { role, expiresAt } = made;
      return { email, role, expiresAt, link, emailStatus: madeStatus };
    },
    readIsEmailOn: async () => isEmailOn,
    sendInvitationAgain: async (invitationId) => {
      const invitation = invitations.find(({ id }) => id === invitationId);
      if (invitation === undefined) {
        throw refusal("invitation_not_found", "This invitation does not work.", 404);
      }
      const made = invitationOf(invitation.email, "Ada Admin", 7, madeStatus);
      invitations = invitations.map((entry) => (entry === invitation ? made : entry));
      const { email, role, expiresAt } = made;
      return { email, role, expiresAt, link, emailStatus: madeStatus };
    },
    revokeInvitation: async (invitationId) => {
      invitations = invitations.filter(({ id }) => id !== invitationId);
    },
    ...leavingPorts,
  };
}

const warehouse: OwnerlessTeam = {
  id: "warehouse",
  name: "Warehouse",
  members: [
    { id: ada.id, name: ada.name },
    { id: cleo.id, name: cleo.name },
    { id: withoutName.id, name: "" },
  ],
};
const reports: OwnerlessTeam = {
  id: "reports",
  name: "Reports for the whole company and its partners",
  members: [{ id: cleo.id, name: cleo.name }],
};

function previewDeletionPorts(
  viewName: PreviewUsersView,
  removeAccount: (userId: string) => void,
): PreviewUsersPorts["deletionPorts"] {
  let hasRefused = false;
  return {
    readDeletionOutlook: async (userId): Promise<DeletionOutlook> => {
      if (viewName === "delete-gone") {
        removeAccount(userId);
        throw accountGone();
      }
      const needsOwners =
        viewName === "delete-owners" || (viewName === "delete-refused" && hasRefused);
      return userId === bea.id
        ? {
            personalDiagramCount: 12,
            deletedTeamCount: 2,
            ownerlessTeams: needsOwners ? [reports, warehouse] : [],
          }
        : { personalDiagramCount: 0, deletedTeamCount: 0, ownerlessTeams: [] };
    },
    deleteUser: async (userId) => {
      if (viewName === "delete-refused" && !hasRefused) {
        // Others joined the person's teams meanwhile.
        hasRefused = true;
        throw refusal(
          "last_owner",
          "A team with other members would have no owner. Make somebody else an owner first.",
          409,
        );
      }
      removeAccount(userId);
    },
    ...leavingPorts,
  };
}
