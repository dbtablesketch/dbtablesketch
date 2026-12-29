// The words about confirming an email and about the emails a person gets (AC-06), apart from `en.ts`
// since only those pages say them.
import type { NotificationKind } from "#lib/server-api/notifications-client.ts";

export const notificationMessages = {
  description:
    "The emails you get about diagrams, discussions and invitations. You always get one when the password or the email of your account changes.",
  kinds: {
    diagram_shared: {
      label: "Diagrams shared with you",
      hint: "When somebody gives you access to a diagram.",
      question: "Stop getting an email when somebody gives you access to a diagram?",
      stopped: "You no longer get an email when somebody gives you access to a diagram.",
    },
    invitation_accepted: {
      label: "Accepted invitations",
      hint: "When somebody accepts your invitation to a team or a diagram.",
      question: "Stop getting an email when somebody accepts your invitation?",
      stopped: "You no longer get an email when somebody accepts your invitation.",
    },
    discussion_mention: {
      label: "Mentions",
      hint: "When somebody mentions you in a discussion.",
      question: "Stop getting an email when somebody mentions you in a discussion?",
      stopped: "You no longer get an email when somebody mentions you in a discussion.",
    },
    discussion_reply: {
      label: "New messages in discussions",
      hint: "When somebody writes in a discussion you take part in, or in one of your personal diagrams.",
      question: "Stop getting an email when somebody writes in your discussions?",
      stopped: "You no longer get an email when somebody writes in your discussions.",
    },
  } satisfies Record<
    NotificationKind,
    { label: string; hint: string; question: string; stopped: string }
  >,
  saved: "Saved.",
  confirmation: {
    confirmed: (email: string) => `${email} is confirmed.`,
    notConfirmed: (email: string) =>
      `${email} is not confirmed. Until it is, you get no emails about diagrams, discussions and invitations.`,
    send: "Send confirmation",
    sending: "Sending...",
    sendAgain: "Send again",
    sent: (email: string) =>
      `An email with a link is on its way to ${email}. The link works once, for 24 hours.`,
  },
  confirmPage: {
    title: "Confirm your email",
    confirming: "Confirming...",
    signInFirst:
      "Sign in with the account this link was sent for. Your email is confirmed right after.",
    linkMissing:
      "This page needs the link from the email. Open it again from there, or send a new one from your account settings.",
    notWorking: (email: string) =>
      `This link does not work for ${email}. It may be for another account, it may have been used or replaced, or it is older than 24 hours.`,
    failed: "Your email could not be confirmed.",
    useOtherAccount: "Sign in with another account",
    openAccountSettings: "Open account settings",
  },
  unsubscribePage: {
    title: "Turn off emails",
    turnOff: "Turn off",
    turningOff: "Turning off...",
    linkMissing: "This page needs the link from the email. Open it again from there.",
    notWorking: "This link does not work. You can turn emails off in your notification settings.",
    openSettings: "Open notification settings",
  },
};
