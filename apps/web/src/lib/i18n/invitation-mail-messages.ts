// The words about the mail of an invitation (TM-09), for a team, a diagram and the instance. Without
// email none of them shows, and `en.ts` has what stands there instead.
import type { PendingEmailStatus } from "#lib/server-api/invitation-email.ts";

const shownOnce = "It is shown only now: when you close this, nobody can see it again.";

export const invitationMailMessages = {
  inviteDescription:
    "The invitation goes out by email, and you get its link as well. It works once, for 7 days, and only for this email.",
  inviteToInstanceDescription:
    "The invitation goes out by email, and you get its link as well. With it they create an account for this email, also while sign-up is off. It works once, for 7 days.",
  sendInvitation: "Send invitation",
  isBeingSent: (email: string) =>
    `We are sending it to ${email}. You can copy the link as well. ${shownOnce}`,
  notSent: (email: string) =>
    `No email went out, so give this link to ${email} yourself. ${shownOnce}`,
  /** Before the status in the lists, for a screen reader. */
  statusPrefix: "Email:",
  statuses: {
    queued: "Waiting",
    sent: "Sent",
    not_sent: "Not sent",
  } satisfies Record<NonNullable<PendingEmailStatus>, string>,
  actionsFor: (email: string) => `Actions for the invitation of ${email}`,
  sendAgain: "Send again",
  sendAgainTitle: "Send the invitation again?",
  sendAgainDescription: (email: string) =>
    `${email} gets a new link, which works for 7 days. The old link stops working.`,
  oldLinkStopped: "The old link does not work any more.",
};
