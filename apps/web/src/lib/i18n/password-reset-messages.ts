// The words of /forgot-password and /reset-password and what /login says of them (AC-05), apart from
// `en.ts` since only those pages say them.
export const passwordResetMessages = {
  forgotPassword: "Forgot password",
  passwordChanged: "Your password is changed. Sign in with it.",
  requestTitle: "Forgot your password?",
  requestDescription: "Enter the email of your account to get a link that sets a new password.",
  sendLink: "Send link",
  sendingLink: "Sending...",
  /** The same after every address, so it tells nobody which ones have an account (AC-05.2). */
  linkSent:
    "If this address has an account here, a mail with a link is on its way. The link works once and for 1 hour.",
  nothingArrived: "Nothing arrived? Look in the spam folder, or check the address and ask again.",
  askAgain: "Ask again",
  emailOff: "This instance does not send email. Ask its admin to reset your password.",
  newPasswordTitle: "Set a new password",
  newPasswordDescription: "You are then signed out everywhere and sign in with the new password.",
  newPasswordLabel: "New password",
  setPassword: "Set password",
  settingPassword: "Setting password...",
  linkMissing:
    "This page needs the link from the mail. Open it again from there, or ask for a new one.",
  linkNotWorking:
    "This link does not work. It may have been used or replaced, or it is older than 1 hour.",
  askForNewLink: "Ask for a new link",
};
