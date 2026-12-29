// The words of people's access to a diagram on a server (TM-03 to TM-07), apart from `en.ts` since
// the static build needs none of them.
export const peopleMessages = {
  /** What the badge beside the diagram's name says (TM-03.4). */
  levelBadges: {
    view: "View only",
    comment: "Can comment",
  },
  /** Why the editor is read-only below edit; also said after the badge. */
  cannotChange: "You can open this diagram, but not change it.",
  /** The person's session ended while they had a diagram open (RT-04.4). */
  sessionEnded: {
    label: "Your session has ended",
    signed_out: {
      title: "You have been signed out.",
      changes: "Your last changes are still here, and are saved once you sign in again.",
    },
    other_account: {
      title: "You are signed in with another account now.",
      changes:
        "Your last changes were not saved. They are still here: save them as a copy to keep them.",
    },
    signIn: "Sign in",
    reload: "Reload",
    saveAsCopy: "Save as a copy",
  },
  /** A save was refused because the person's level dropped, or they have none any more (TM-03.5). */
  accessEnded: {
    label: "Your access has changed",
    lowered: "You can no longer edit this diagram.",
    gone: "You no longer have access to this diagram.",
    deleted: "This diagram was deleted.",
    keepChanges:
      "Your last changes were not saved. They are still here: save them as a copy of your own, or export them.",
    saveAsCopy: "Save as a copy",
    export: "Export",
  },
  /** Why something chosen on a dashboard card did not work, when access has changed (TM-03.6). */
  cardProblems: {
    lowered:
      "Your access to this diagram has changed, and it does not allow this any more. Reload the page to see what you can do.",
    gone: "You no longer have access to this diagram, or it was deleted. It leaves the list when you reload the page.",
  },
  /** A version's page asked to restore it, which this person may not (VH-04.1). */
  versionNotRestored: "The version was not restored",
  /** Why Copy link and Copy as Markdown are disabled for somebody who cannot make it public. */
  publicByManager:
    "A private diagram has no link to copy. Somebody who manages its access can make it public.",
  /** Manage access (TM-04): people and groups above General access. */
  manageAccess: {
    dialogText: "Choose who can open this diagram and what they can do with it.",
    heading: "People and groups",
    loading: "Loading who has access...",
    failed: "Who has access could not be loaded",
    tryAgain: "Try again",
    levels: {
      view: "Can view",
      comment: "Can comment",
      edit: "Can edit",
      admin: "Can manage access",
    },
    /** What a screen reader says of an entry's level choice (TM-04.7). */
    accessOf: (name: string, levelName: string) => `Access for ${name}, ${inSentence(levelName)}`,
    levelMenu: "Access",
    remove: "Remove",
    removeAccessOf: (name: string) => `Remove access for ${name}`,
    you: "(you)",
    guest: "Guest",
    group: "Group",
    everyone: "Everybody in the team",
    owner: "Owns this diagram and can always manage access",
    teamManagers: "Owners and admins of the team can always manage access",
    /** Where the level a person really has comes from (TM-04.3). */
    givenDirectly: (levelName: string) => `${levelName}, given directly`,
    fromGroup: (levelName: string, groupName: string) => `${levelName}, from ${groupName}`,
    /** A group gives more than the person's own entry says (TM-04.5). */
    stillFromGroup: (levelName: string, groupName: string) =>
      `Still ${inSentence(levelName)}, from ${groupName}.`,
    search: "Add people or groups of the team",
    searchPlaceholder: "Name or email",
    searchMatches: "People and groups to add",
    noMatches: "Nobody else in the team has this name or email.",
    newEntry: "whoever you add",
    changed: (name: string, levelName: string) => `${name}: ${levelName}`,
    removed: (name: string) => `${name} was removed from the list.`,
    removeOwnTitle: "Remove your own access?",
    lowerOwnTitle: "Lower your own access?",
    ownText:
      "You may not be able to manage access to this diagram any more, and you cannot give it back to yourself.",
    lowerOwn: "Lower my access",
    removeOwn: "Remove my access",
    cancel: "Cancel",
    /** The person's admin level ended while the dialog was open (TM-07.4). */
    ended: "You can no longer manage access to this diagram.",
  },
  /** Guests in Manage access (TM-06.1, TM-06.5). */
  guests: {
    heading: "Guests",
    /** The server's words when a guest is given more (`guest_level`). */
    hint: "Guests can view or comment. To edit together, use a team.",
    invite: "Invite a guest",
    inviteTitle: "Invite a guest",
    level: "What they can do",
    invitationDetails: (levelName: string, inviterName: string, date: string) =>
      `Invited: ${inSentence(levelName)}, by ${inviterName}, until ${date}`,
    revoked: (email: string) => `The invitation of ${email} no longer works.`,
    notRevoked: "The invitation was not revoked",
  },
  /** /invite for one diagram (TM-06.2); what both kinds say is in `en.ts`, invitationPage. */
  diagramInvitation: {
    title: (diagramName: string) => `Open ${diagramName}`,
    invitedBy: (inviterName: string, diagramName: string) =>
      `${inviterName} invited you to the diagram ${diagramName}.`,
    diagram: "Diagram",
    level: "Access",
    open: "Open the diagram",
    opening: "Opening...",
  },
  /** A team's groups, /settings/teams/<team id>/groups (TM-05.6). */
  teamGroups: {
    heading: "Groups",
    linkText: "Give several people of the team access to a diagram in one step.",
    link: "See the groups",
    description:
      "A group can be given access to a diagram in Manage access, like a person. Its default level is what it gets on every diagram made in the team or moved into it from now on. Changing it changes nothing on the diagrams that are there already.",
    loading: "Loading the groups...",
    failed: "Could not load the groups.",
    newGroup: "New group",
    newGroupText: "Choose its members after you have made it.",
    name: "Group name",
    create: "Create group",
    created: (name: string) => `The group ${name} was made.`,
    noLevel: "None",
    defaultLevel: "Default level",
    defaultLevelIs: (levelName: string) => `Default level: ${levelName}`,
    defaultLevelOf: (name: string, levelName: string) => `Default level of ${name}: ${levelName}`,
    defaultLevelChanged: (name: string, levelName: string) =>
      `Default level of ${name}: ${levelName}, for diagrams made or moved here from now on.`,
    memberCount: (count: number) => (count === 1 ? "1 member" : `${count} members`),
    everyone: "Always holds everybody in the team.",
    noMembers: "Nobody is in this group yet.",
    membersOf: (name: string) => `Members of ${name}`,
    members: "Members",
    changeMembersOf: (name: string) => `Change the members of ${name}`,
    membersText: "Choose who is in this group. Their access changes with it.",
    membersSaved: (name: string) => `The members of ${name} are saved.`,
    save: "Save",
    rename: "Rename",
    renameGroup: (name: string) => `Rename ${name}`,
    renameText: "The group keeps its members and its access.",
    renamed: (name: string) => `The group is called ${name} now.`,
    delete: "Delete",
    deleteGroup: (name: string) => `Delete ${name}`,
    deleteTitle: (name: string) => `Delete ${name}?`,
    countingDiagrams: "Counting the diagrams...",
    deleteWarning: (diagramCount: number | null) => {
      const consequence =
        "Its members keep only the access they have in other ways. This cannot be undone.";
      if (diagramCount === null) {
        return `Diagrams may be shared with this group. ${consequence}`;
      }
      if (diagramCount === 0) {
        return "No diagram is shared with this group. This cannot be undone.";
      }
      return diagramCount === 1
        ? `1 diagram is shared with this group. ${consequence}`
        : `${diagramCount} diagrams are shared with this group. ${consequence}`;
    },
    deleted: (name: string) => `The group ${name} was deleted.`,
  },
  /** The way from a team's page to its audit log (SV-12.7). */
  teamAudit: {
    linkText: "See who came, left and was given access, and who changed it.",
    link: "See the audit log",
  },
  /** The way from a team's page to the API tokens that open it (AP-01.8). */
  teamTokens: {
    heading: "API tokens",
    linkText: "See which programs can reach the team's diagrams, whose they are, and stop them.",
    link: "See the API tokens",
  },
  /** Leave in a card's menu under Shared with me (TM-06.4). */
  leaveDiagram: {
    menuItem: "Leave",
    title: (diagramName: string) => `Leave ${diagramName}?`,
    text: "You can no longer open this diagram, and it leaves Shared with me. To come back you need a new invitation.",
    cancel: "Cancel",
    leave: "Leave",
    left: (diagramName: string) => `You left ${diagramName}.`,
    failed: "You did not leave the diagram",
  },
  /** Shared with me after its last diagram went. */
  nothingShared: "Nothing is shared with you.",
};

/** A level's name in the middle of a sentence. */
function inSentence(levelName: string): string {
  return levelName.charAt(0).toLowerCase() + levelName.slice(1);
}
