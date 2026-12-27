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
  /** A save was refused because the person's level dropped, or they have none any more (TM-03.5). */
  accessEnded: {
    label: "Your access has changed",
    lowered: "You can no longer edit this diagram.",
    gone: "You no longer have access to this diagram.",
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
  /** Why the Share menu's entries are disabled for somebody who cannot make the diagram public. */
  publicByManager: "This diagram is private. Somebody who manages its access can make it public.",
};
