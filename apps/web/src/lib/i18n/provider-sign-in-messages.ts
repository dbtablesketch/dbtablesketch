// The words of signing in at the provider on /login, /invite and /settings/account (TM-08), apart from
// `en.ts` since only the server build says them.
export const providerSignInMessages = {
  /** What the provider is called in a sentence while nobody knows its name. */
  unnamedProvider: "the sign-in provider",
  continueWith: (providerName: string) => `Continue with ${providerName}`,
  or: "or",

  signInAsAdmin: "Sign in as admin",
  adminsOnly: "Only the admins of this server can sign in with a password.",
  providerNotWorking:
    "Signing in at the provider does not work at the moment. Ask the admin of this server.",
  signOutThereToo: (providerName: string) => `Sign out of ${providerName} too`,
  signedOutHere: (providerName: string) =>
    `You are signed out here. You may still be signed in at ${providerName}.`,

  /** Why the way back from the provider signed nobody in, by the server's code (TM-08.3). */
  signInRefusals: {
    sign_in_failed: (providerName: string) =>
      `Signing in at ${providerName} did not work. Try again.`,
    no_account: (providerName: string) =>
      `This sign-in has no account here. If you have one, sign in with your password and connect ${providerName} in your account settings.`,
    invitation_email_mismatch: (providerName: string) =>
      `The invitation is for another email than the one you have at ${providerName}.`,
    account_suspended: () => "This account is suspended. Ask the admin of this server.",
    too_many_sign_ins: () => "Too many failed sign-ins. Try again later.",
    internal: () => "Something went wrong on the server. Try again in a moment.",
  },
  /** Why connecting or signing in again did not work, by the server's code (TM-08.6, TM-08.9). */
  accountRefusals: {
    sign_in_failed: (providerName: string) =>
      `Signing in at ${providerName} did not work. Try again.`,
    no_account: (providerName: string) =>
      `This sign-in at ${providerName} cannot be used on this server. Ask its admin.`,
    identity_in_use: (providerName: string) =>
      `This sign-in at ${providerName} is connected to another account here.`,
    already_connected: (providerName: string) =>
      `Your account is connected to ${providerName} already. Disconnect it first.`,
    sign_in_again: (providerName: string) =>
      `That did not show that it is you. Sign in at ${providerName} again, with the sign-in your account is connected to.`,
    account_suspended: () => "This account is suspended. Ask the admin of this server.",
    too_many_sign_ins: () => "Too many failed sign-ins. Try again later.",
    internal: () => "Something went wrong on the server. Try again in a moment.",
  },

  invitation: {
    continueWithInvitedEmail: (providerName: string) =>
      `Continue with ${providerName}, where you have the invited email.`,
  },

  account: {
    heading: (providerName: string) => `Sign in with ${providerName}`,
    notConnected: (providerName: string) =>
      `Connect your account, and you can sign in here with the account you have at ${providerName}.`,
    connected: (providerName: string) =>
      `Your account is connected. You can sign in here with the account you have at ${providerName}.`,
    onlyWay: "This is the only way you can sign in, so it stays connected.",
    cannotConnect:
      "Your account has no password to show that it is you, so it cannot be connected. Ask the admin of this server.",
    loadFailed: "Could not load how you sign in.",
    connect: (providerName: string) => `Connect ${providerName}`,
    connectTitle: (providerName: string) => `Connect ${providerName}?`,
    connectDescription: (providerName: string) =>
      `Enter your password, then sign in at ${providerName}. That leads you back here.`,
    disconnect: (providerName: string) => `Disconnect ${providerName}`,
    disconnectTitle: (providerName: string) => `Disconnect ${providerName}?`,
    disconnectDescription: (providerName: string) =>
      `You then sign in here with your password only. Where else you signed in at ${providerName}, you are signed out of this server.`,
    teamsEnded: (teamNames: string) =>
      `You leave the teams you are in because of the provider: ${teamNames}.`,
    connectedNotice: (providerName: string) => `Your account is connected to ${providerName}.`,
    disconnectedNotice: (providerName: string) =>
      `Your account is no longer connected to ${providerName}.`,

    signInAgain: (providerName: string) => `Sign in again at ${providerName}`,
    signInAgainReason: (providerName: string) =>
      `To show that it is you, sign in at ${providerName} again. It leads you back here, and what you typed is still there, but for a password.`,
    emailChangeHint: (providerName: string) =>
      `You may be asked to sign in at ${providerName} again to change your email.`,
    deleteHint: (providerName: string) =>
      `You may be asked to sign in at ${providerName} again first.`,
    changesKept: "Your changes are still here. Save them now.",
    passwordAgain: "Enter the new password again and save it now.",
    setPassword: "Set password",
    settingPassword: "Setting password...",
    passwordSet:
      "Password set. You stay signed in here; every other browser and device is signed out.",
    noPasswordDescription: (providerName: string) =>
      `Your account has no password. With one you can sign in here without ${providerName}.`,
  },
};

type Refusals = Record<string, (providerName: string) => string>;

/**
 * The sentence for a refusal in an address, or null for a code nobody knows: anybody can write an
 * address, so nothing of it is ever shown.
 */
export function refusalSentence(
  refusals: Refusals,
  code: string | null,
  providerName: string | null,
): string | null {
  if (code === null || !Object.hasOwn(refusals, code)) {
    return null;
  }
  return refusals[code]?.(providerName ?? providerSignInMessages.unnamedProvider) ?? null;
}
