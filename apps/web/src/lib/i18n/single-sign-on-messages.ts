// The words of single sign-on: its section in the instance settings (TM-08.1, TM-08.8) and Members from
// the provider on a team's page (TM-10.1, TM-10.6), apart from `en.ts` since only those say them.
export const singleSignOnMessages = {
  heading: "Single sign-on",
  description:
    "Lets people sign in with the account they have at your organization, through one OpenID Connect provider. Without a provider, nothing changes.",
  loadFailed: "Could not load the single sign-on settings.",
  setByEnvironment: "Set by the environment.",

  redirectAddressLabel: "Redirect address",
  redirectAddressHint: "Register this server at the provider first, with this address.",
  copyRedirectAddress: "Copy address",
  redirectAddressCopied: "Address copied.",
  redirectAddressNotCopied:
    "The browser did not let the address be copied. It is selected: copy it yourself.",
  publicUrlMissing:
    "Set DBTABLESKETCH_PUBLIC_URL on the server before you set a provider: the address the provider sends people back to starts with it.",

  issuerLabel: "Issuer",
  issuerHint:
    "The provider's address, like https://login.example.com. Saving asks the provider whether it is right. Leave it empty for no provider.",
  clientIdLabel: "Client ID",
  clientIdHint: "The provider gives it to you when you register this server.",
  clientSecretLabel: "Client secret",
  clientSecretHint: "It comes with the client ID.",
  clientSecretSaved: "A client secret is saved. Leave this empty to keep it.",
  clientSecretAgain:
    "Enter the client secret again: the saved one is used only for the issuer and client ID it was entered for.",
  buttonNameLabel: "Name of the provider",
  buttonNameHint: 'People see it on the button, as "Continue with Example".',
  /** What the provider is called without a name, as the server says it too. */
  usualProviderName: "single sign-on",

  joining: "Who can sign in",
  createsAccountsLabel: "Create accounts at the first sign-in",
  createsAccountsHint:
    "Somebody without an account here gets one when they sign in at the provider. While it is off, people connect the account they have, or come with an invitation.",
  requiredClaimLabel: "Required claim",
  requiredClaimHint:
    "Only people with this claim can sign in. Empty for everybody at the provider.",
  requiredClaimValueLabel: "Required value",
  requiredClaimValueHint: "The value the claim has, or has in its list.",
  groupsClaimLabel: "Claim with the groups",
  groupsClaimHint:
    "The claim that lists a person's groups, often groups. Each team can then choose the groups its members come from. Empty for no members from the provider.",
  sessionHoursLabel: "Hours until people sign in again",
  sessionHoursHint:
    "How long a sign-in at the provider lasts, from 1 to 720 hours. Whoever has left your organization is out after that at the latest.",
  sessionHoursInvalid: "Give a whole number of hours from 1 to 720.",
  passwordSignInLabel: "Sign in with a password",
  passwordSignInHint:
    "While it is off, only the admins of this server can sign in with a password, and nobody can create an account with one.",
  passwordSignInNeedsProvider: "Set a provider and save before you turn this off.",
  passwordSignInNeedsSavedProvider:
    "Save the other issuer first. You then see how many people have not connected to it.",

  /** What a save would do that nobody might expect. */
  membersStay:
    "Members the provider put into teams stay in them, and the provider no longer changes or removes them. The teams' owners and admins do that by hand from then on.",
  nobodyConnected:
    "Passwords are off, and nobody has connected their account to the new issuer. Until they do, only the admins of this server can sign in. Turn passwords on while people connect.",

  /** What keeps a provider that is set from working, by the server's code. */
  problems: {
    client_id_required: "A provider is set, but no client ID, so nobody can sign in there.",
    required_claim_required:
      "A provider is set, but the required value has no claim, so nobody can sign in there.",
    required_claim_value_required:
      "A provider is set, but the required claim has no value, so nobody can sign in there.",
    client_secret_required:
      "A provider is set, but the client secret must be entered again, so nobody can sign in there until then.",
    public_url_required:
      "A provider is set, but DBTABLESKETCH_PUBLIC_URL is not set on the server, so nobody can sign in there.",
  } as Record<string, string>,
  otherProblem: "A provider is set, but these settings do not work, so nobody can sign in there.",

  save: "Save single sign-on",
  saving: "Saving...",
  saved: "Single sign-on settings saved.",

  passwordsOffTitle: "Turn off signing in with a password?",
  peopleNotConnected: (count: number, providerName: string) => {
    if (count === 0) {
      return `Everybody has connected their account to ${providerName}.`;
    }
    return count === 1
      ? `1 person has not connected their account to ${providerName} yet. Once signed out, they cannot sign in again.`
      : `${count} people have not connected their account to ${providerName} yet. Once signed out, they cannot sign in again.`;
  },
  adminsKeepPasswords:
    "This is not so for the admins of this server, who are counted too: they can always use their password. You are not locked out, also when you have not connected your own account.",
  sessionsStay: "Nobody is signed out now, and you can turn passwords on again here.",
  turnPasswordsOff: "Turn off passwords",

  team: {
    fromProvider: "From the sign-in provider",
    fromProviderHint:
      "The sign-in provider decides who comes from it and with which role. Such a member can leave, and an owner can make them an owner, which the provider then leaves alone.",
    heading: (providerName: string) => `Members from ${providerName}`,
    description:
      "People whose groups at the sign-in provider have one of these values join the team when they sign in there. With more than one, they get the higher role.",
    failed: "Could not load the values.",
    noValues: "No value yet, so nobody joins the team this way.",
    valueLabel: "Value",
    valueHint: "A group exactly as the provider writes it, like designers.",
    add: "Add",
    added: (value: string, roleName: string) => `People with ${value} join as ${roleName}.`,
    removeValue: (value: string) => `Remove ${value}`,
    removeTitle: (value: string) => `Remove ${value}?`,
    removeDescription: (value: string) =>
      `People who are in the team only because of ${value} leave it at their next sign-in, which is when their session ends at the latest. The diagrams they created stay in the team.`,
    removed: (value: string) => `${value} is removed.`,
  },
};
