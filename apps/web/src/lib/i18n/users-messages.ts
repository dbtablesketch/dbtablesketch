// The words of /settings/users (SV-10), apart from `en.ts` since only that page says them.
import type { UserChange } from "#lib/features/users/users-state.svelte.ts";

type ChangeWords = {
  /** The entry of the row's menu and the button of the question. */
  action: string;
  title: (name: string) => string;
  description: string;
  /** What the question says to somebody who asks it about themself. */
  ownTitle?: string;
  ownDescription?: string;
  /** What is announced once it is done. */
  done: (name: string) => string;
};

const changes: Record<UserChange, ChangeWords> = {
  suspend: {
    action: "Suspend",
    title: (name) => `Suspend ${name}?`,
    description:
      "They are signed out everywhere at once and cannot sign in until an admin unsuspends them. Their diagrams, their teams and what is shared with them stay as they are.",
    ownTitle: "Suspend your own account?",
    ownDescription:
      "You are signed out everywhere at once and cannot sign in until another admin unsuspends you. Your diagrams and teams stay as they are.",
    done: (name) => `${name} is suspended.`,
  },
  unsuspend: {
    action: "Unsuspend",
    title: (name) => `Unsuspend ${name}?`,
    description:
      "They can sign in again with the password they had. Their diagrams, teams and role are as before.",
    done: (name) => `${name} can sign in again.`,
  },
  "make-admin": {
    action: "Make admin",
    title: (name) => `Make ${name} an admin?`,
    description:
      "They can then change the settings of this server and manage every account, yours too. It does not show them anybody's diagrams or teams.",
    done: (name) => `${name} is an admin now.`,
  },
  "remove-admin": {
    action: "Remove as admin",
    title: (name) => `Remove ${name} as admin?`,
    description:
      "They can no longer change the settings of this server or manage accounts. Their own account, diagrams and teams stay as they are.",
    ownTitle: "Remove yourself as admin?",
    ownDescription:
      "You can no longer change the settings of this server or manage accounts, and this page closes for you. Only another admin can make you an admin again.",
    done: (name) => `${name} is no longer an admin.`,
  },
  "remove-photo": {
    action: "Remove photo",
    title: (name) => `Remove the photo of ${name}?`,
    description:
      "Their initials show in its place for everybody. They can upload another photo. The audit log says that you removed it.",
    done: (name) => `The photo of ${name} is removed.`,
  },
};

export const usersMessages = {
  heading: "Users",
  description:
    "Everybody with an account on this server. Being an admin shows you nobody's diagrams or teams.",
  loading: "Loading the accounts...",
  loadingMore: "Loading more accounts...",
  failed: "Could not load the accounts.",
  moreFailed: "Could not load more accounts.",
  tryAgain: "Try again",
  search: "Search",
  searchPlaceholder: "Name or email",
  list: "Accounts",
  you: "(you)",
  admin: "Admin",
  suspended: "Suspended",
  created: (day: string) => `Created ${day}`,
  lastSignIn: (day: string) => `Last sign-in ${day}`,
  noSignIn: "No sign-in known",
  actionsFor: (name: string) => `Actions for ${name}`,
  lastAdminReason: "You are the last admin. Make somebody else an admin first.",
  noMatches: "No account has this in its name or email.",
  loadedCount: (count: number) =>
    count === 1 ? "1 account loaded, more follow." : `${count} accounts loaded, more follow.`,
  allLoaded: (count: number) =>
    count === 1 ? "1 account, no more." : `${count} accounts, no more.`,
  cancel: "Cancel",
  close: "Close",
  changes,
  invite: "Invite a person",
  inviteDescription:
    "You get a link to give to them. With it they create an account for this email, also while sign-up is off. It works once, for 7 days.",
  invitationsFailed: "Could not load the invitations.",
  invitationDetails: (inviterName: string, date: string) =>
    `Invited by ${inviterName}, until ${date}`,
  deleteAccount: "Delete account",
  deleteTitle: (name: string) => `Delete the account of ${name}?`,
  readingDeletion: "Looking up what goes with the account...",
  deletionFailed: "Could not look up what goes with the account.",
  deleteWarning: (personalDiagramCount: number) => {
    if (personalDiagramCount === 0) {
      return "This deletes the account. It has no personal diagrams. This cannot be undone.";
    }
    const diagrams =
      personalDiagramCount === 1
        ? "its personal diagram"
        : `its ${personalDiagramCount} personal diagrams`;
    return `This deletes the account and ${diagrams}. This cannot be undone.`;
  },
  teamsDeleted: (teamCount: number) =>
    teamCount === 1
      ? "A team with its diagrams goes too, since nobody else is in it."
      : `${teamCount} teams with their diagrams go too, since nobody else is in them.`,
  newOwners: "New owners",
  newOwnersHint:
    "This person is the only owner of a team with other members. Choose who owns it now.",
  newOwnerOf: (teamName: string) => `New owner of ${teamName}`,
  chooseMember: "Choose a member",
  memberWithoutName: "Member without a name",
  typeEmail: "Type their email to confirm",
  deleted: (name: string) => `The account of ${name} was deleted.`,
};
