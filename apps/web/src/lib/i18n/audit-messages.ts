// The words of the audit log's pages (SV-12.7), apart from `en.ts` since only those pages say them.
export const auditMessages = {
  heading: "Audit log",
  instanceDescription:
    "Who signed in, whose account changed and who changed the settings of this server. What happens in a team is in the team's own log.",
  teamDescription:
    "Who came into the team or left it, and who changed its roles, its groups and the access to its diagrams.",
  loading: "Loading the audit log...",
  failed: "Could not load the audit log.",
  tryAgain: "Try again",
  filters: "Filters",
  person: "Person",
  personPlaceholder: "Search by name",
  people: "People",
  noPeople: "Nobody in this log has that name.",
  peopleFailed: "Could not search for people.",
  /** The person of an address whose name no event on the page tells. */
  chosenPerson: "The chosen person",
  removePerson: (name: string) => `Remove the filter by ${name}`,
  kind: "What happened",
  everyKind: "Everything",
  fromDay: "From",
  toDay: "Until",
  clearFilters: "Clear filters",
  exportAs: { csv: "Export as CSV", json: "Export as JSON" },
  events: "Events",
  from: (clientAddress: string) => `from ${clientAddress}`,
  idOf: (id: string) => `Id: ${id}`,
  noEvents: "Nothing has happened yet that this log is about.",
  noMatches: "No event matches these filters.",
  showMore: "Show more",
  showingMore: "Loading more...",
  moreFailed: "Could not load more events.",
  shownCount: (count: number) => `The newest ${count} events are shown.`,
  allShown: (count: number) => (count === 1 ? "1 event, no more." : `${count} events, no more.`),

  deletedAccount: "Deleted account",
  /** For one that was deleted or moved to another place, which the log does not tell apart. */
  goneDiagram: "a diagram no longer in the team",
  deletedTeam: "Deleted team",
  deletedGroup: "Deleted group",
  unnamedAccount: "An account without a name",
  operator: "The operator of the server",
  somebody: "somebody",
  roles: { member: "member", admin: "admin", owner: "owner" },
  visibilities: { private: "private", public: "public" },
  tokenScopes: { read: "read only", read_write: "read and write" },
  unnamedToken: "without a name",
  unnamedProvider: "an unknown provider",
  on: "On",
  off: "Off",
  emptyValue: "nothing",
  emailSetting: (fieldName: string) => `Email, ${fieldName}`,
  singleSignOnSetting: (fieldName: string) => `Single sign-on, ${fieldName}`,
  assistantSetting: (fieldName: string) => `Assistant, ${fieldName}`,

  /** What the filter calls each kind of event. */
  kindNames: {
    team_renamed: "Team renamed",
    team_deleted: "Team deleted",
    member_joined: "Member joined",
    member_role_changed: "Role changed",
    member_removed: "Member removed",
    member_left: "Member left",
    group_created: "Group made",
    group_changed: "Group changed",
    group_deleted: "Group deleted",
    group_member_added: "Added to a group",
    group_member_removed: "Removed from a group",
    claim_value_added: "People from the provider taken in",
    claim_value_removed: "People from the provider no longer taken in",
    invitation_created: "Invited to the team",
    invitation_revoked: "Team invitation revoked",
    api_token_created: "API token made",
    api_token_revoked: "API token revoked",
    diagram_access_given: "Diagram access given",
    diagram_access_changed: "Diagram access changed",
    diagram_access_removed: "Diagram access removed",
    diagram_guest_joined: "Guest joined",
    diagram_guest_left: "Guest left",
    diagram_invitation_created: "Guest invited",
    diagram_invitation_revoked: "Guest invitation revoked",
    diagram_visibility_changed: "Diagram made public or private",
    diagram_share_link_replaced: "Public link replaced",
    diagram_version_deleted: "Diagram version deleted",
    diagram_moved: "Diagram moved",
    diagram_deleted: "Diagram deleted",
    setting_changed: "Setting changed",
    account_created: "Account created",
    account_deleted: "Account deleted",
    account_suspended: "Account suspended",
    account_unsuspended: "Account no longer suspended",
    account_role_changed: "Server admin made or removed",
    account_photo_removed: "Photo removed by an admin",
    account_invitation_created: "Invited to this server",
    account_invitation_revoked: "Server invitation revoked",
    account_api_token_created: "Personal API token made",
    account_api_token_revoked: "Personal API token revoked",
    account_ai_key_set: "Own AI key added",
    account_ai_key_changed: "Own AI key changed",
    account_ai_key_deleted: "Own AI key deleted",
    signed_in: "Signed in",
    sign_in_failed: "Sign-in failed",
    signed_out_everywhere: "Signed out everywhere",
    password_changed: "Password changed",
    password_reset: "Password reset",
    email_changed: "Email changed",
    provider_connected: "Sign-in provider connected",
    provider_disconnected: "Sign-in provider disconnected",
    team_log_exported: "Log exported",
    instance_log_exported: "Log exported",
  },

  /** What an event says. `actor` is who did it, `person` whom it is about. */
  sentences: {
    teamRenamed: (actor: string, oldName: string, newName: string) =>
      `${actor} renamed the team from ${oldName} to ${newName}`,
    teamDeleted: (actor: string) => `${actor} deleted a team`,
    memberJoined: (person: string, role: string) => `${person} joined the team as ${role}`,
    memberJoinedByProvider: (person: string, role: string) =>
      `${person} joined the team as ${role} through the sign-in provider`,
    roleChanged: (actor: string, person: string, oldRole: string, newRole: string) =>
      `${actor} changed ${person}'s role from ${oldRole} to ${newRole}`,
    ownRoleChanged: (actor: string, oldRole: string, newRole: string) =>
      `${actor} changed their own role from ${oldRole} to ${newRole}`,
    roleChangedByProvider: (person: string, oldRole: string, newRole: string) =>
      `The sign-in provider changed ${person}'s role from ${oldRole} to ${newRole}`,
    memberRemoved: (actor: string, person: string, role: string) =>
      `${actor} removed ${person} (${role}) from the team`,
    memberLeft: (person: string, role: string) => `${person} (${role}) left the team`,
    memberLeftByProvider: (person: string, role: string) =>
      `${person} (${role}) is no longer in the team, which followed the sign-in provider`,
    claimValueAdded: (actor: string, claimValue: string, role: string) =>
      `${actor} let people with ${claimValue} at the sign-in provider join as ${role}`,
    claimValueRemoved: (actor: string, claimValue: string) =>
      `${actor} stopped letting people with ${claimValue} at the sign-in provider join`,
    groupCreated: (actor: string, group: string, level: string) =>
      `${actor} made the group ${group} (default level: ${level})`,
    groupRenamed: (actor: string, oldName: string, newName: string) =>
      `${actor} renamed the group ${oldName} to ${newName}`,
    groupLevelChanged: (actor: string, group: string, oldLevel: string, newLevel: string) =>
      `${actor} changed the default level of the group ${group} from ${oldLevel} to ${newLevel}`,
    groupRenamedWithLevel: (sentence: string, oldLevel: string, newLevel: string) =>
      `${sentence} and changed its default level from ${oldLevel} to ${newLevel}`,
    groupDeleted: (actor: string, group: string) => `${actor} deleted the group ${group}`,
    groupMemberAdded: (actor: string, person: string, group: string) =>
      `${actor} added ${person} to the group ${group}`,
    groupMemberRemoved: (actor: string, person: string, group: string) =>
      `${actor} removed ${person} from the group ${group}`,
    invited: (actor: string, invited: string, role: string) =>
      `${actor} invited ${invited} to the team as ${role}`,
    invitationRevoked: (actor: string, role: string) =>
      `${actor} revoked an invitation to the team as ${role}`,
    teamTokenCreated: (person: string, token: string, scope: string) =>
      `${person} made the API token ${token} for the team: ${scope}`,
    teamTokenRevoked: (actor: string, person: string, token: string) =>
      `${actor} revoked the API token ${token} of ${person} for the team`,
    ownTeamTokenRevoked: (person: string, token: string) =>
      `${person} revoked their own API token ${token} for the team`,
    personalTokenCreated: (person: string, token: string, scope: string) =>
      `${person} made the API token ${token} for their own diagrams: ${scope}`,
    personalTokenRevoked: (person: string, token: string) =>
      `${person} revoked the API token ${token} for their own diagrams`,
    ownAiKeySet: (person: string, provider: string) =>
      `${person} added an AI key of their own for ${provider}`,
    ownAiKeyChanged: (person: string, provider: string) =>
      `${person} changed their own AI key for ${provider}`,
    ownAiKeyDeleted: (person: string, provider: string) =>
      `${person} deleted their own AI key for ${provider}`,
    accessGiven: (actor: string, who: string, diagram: string, level: string) =>
      `${actor} gave ${who} access to ${diagram}: ${level}`,
    ownAccessGiven: (person: string, diagram: string, level: string) =>
      `${person} got access to ${diagram}: ${level}`,
    accessChanged: (
      actor: string,
      who: string,
      diagram: string,
      oldLevel: string,
      newLevel: string,
    ) => `${actor} changed the access of ${who} to ${diagram} from ${oldLevel} to ${newLevel}`,
    ownAccessChanged: (person: string, diagram: string, oldLevel: string, newLevel: string) =>
      `The access of ${person} to ${diagram} changed from ${oldLevel} to ${newLevel}`,
    accessRemoved: (actor: string, who: string, diagram: string, level: string) =>
      `${actor} removed the access of ${who} to ${diagram}: ${level}`,
    ownAccessRemoved: (person: string, diagram: string, level: string) =>
      `${person} removed their own access to ${diagram}: ${level}`,
    guestJoined: (person: string, diagram: string, level: string) =>
      `${person} joined ${diagram} as a guest: ${level}`,
    guestLeft: (person: string, diagram: string) => `${person}, a guest, left ${diagram}`,
    guestInvited: (actor: string, invited: string, diagram: string, level: string) =>
      `${actor} invited ${invited} to ${diagram} as a guest: ${level}`,
    guestInvitationRevoked: (actor: string, diagram: string) =>
      `${actor} revoked the invitation of a guest to ${diagram}`,
    visibilityChanged: (actor: string, diagram: string, visibility: string) =>
      `${actor} made ${diagram} ${visibility}`,
    shareLinkReplaced: (actor: string, diagram: string) =>
      `${actor} gave ${diagram} a new public link in place of the old one`,
    versionDeleted: (actor: string, diagram: string, author: string) =>
      `${actor} deleted a version of ${diagram} that was tagged by ${author}`,
    diagramMovedIn: (actor: string, diagram: string) => `${actor} moved ${diagram} into the team`,
    diagramMovedOut: (actor: string, diagram: string) =>
      `${actor} moved ${diagram} out of the team`,
    someDiagram: "a diagram",
    diagramDeleted: (actor: string) => `${actor} deleted a diagram`,
    settingChanged: (actor: string, setting: string) => `${actor} changed the setting ${setting}`,
    settingValueChanged: (actor: string, setting: string, oldValue: string, newValue: string) =>
      `${actor} changed the setting ${setting} from ${oldValue} to ${newValue}`,
    accountCreated: (person: string) => `${person} created an account`,
    accountCreatedBy: {
      setup: (person: string) => `${person} set the server up and created its first account`,
      sign_up: (person: string) => `${person} created an account by public sign-up`,
      invitation: (person: string) => `${person} created an account with an invitation`,
      provider: (person: string) =>
        `${person} got an account by signing in at the sign-in provider`,
    },
    ownAccountDeleted: "Somebody deleted their account",
    accountDeleted: (actor: string) => `${actor} deleted the account of somebody else`,
    invitedToServer: (actor: string, invited: string) =>
      `${actor} invited ${invited} to create an account`,
    serverInvitationRevoked: (actor: string) =>
      `${actor} revoked an invitation to create an account`,
    accountSuspended: (actor: string, person: string) =>
      `${actor} suspended the account of ${person}`,
    accountUnsuspended: (actor: string, person: string) =>
      `${actor} ended the suspension of the account of ${person}`,
    ownAccountSuspended: (person: string) => `${person} suspended their own account`,
    accountPhotoRemoved: (actor: string, person: string) =>
      `${actor} removed the photo of ${person}`,
    ownAccountPhotoRemoved: (person: string) => `${person} removed their own photo as an admin`,
    instanceRoleChanged: (actor: string, person: string, oldRole: string, newRole: string) =>
      `${actor} changed ${person}'s role on this server from ${oldRole} to ${newRole}`,
    ownInstanceRoleChanged: (actor: string, oldRole: string, newRole: string) =>
      `${actor} changed their own role on this server from ${oldRole} to ${newRole}`,
    signedIn: (person: string) => `${person} signed in`,
    signedInWithPassword: (person: string) => `${person} signed in with their password`,
    signedInAtProvider: (person: string) => `${person} signed in at the sign-in provider`,
    signInFailed: (person: string) =>
      `Somebody tried to sign in to the account of ${person} with a wrong password`,
    signInRefusedFor: {
      account_suspended: (person: string) =>
        `Somebody tried to sign in to the suspended account of ${person} with the right password`,
      password_sign_in_off: (person: string) =>
        `Somebody tried to sign in to the account of ${person} with the right password, but only server admins can sign in with one`,
    },
    suspendedAtProvider: (person: string) =>
      `Somebody signed in at the sign-in provider to the suspended account of ${person} and was not let in`,
    signedOutEverywhere: (person: string) => `${person} signed out everywhere`,
    passwordChanged: (person: string) => `${person} changed their password`,
    passwordResetByMail: (person: string) =>
      `${person} set a new password with a link sent by email`,
    passwordReset: (actor: string, person: string) => `${actor} reset the password of ${person}`,
    emailChanged: (person: string) => `${person} changed their email address`,
    providerConnected: (person: string) =>
      `${person} connected their account to the sign-in provider`,
    providerDisconnected: (person: string) =>
      `${person} disconnected their account from the sign-in provider`,
    logExported: (actor: string, format: string) => `${actor} exported this log as ${format}`,
  },
};
