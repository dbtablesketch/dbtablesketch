// The words of the Email section in the instance settings (SV-11), apart from `en.ts` since only that
// section says them.
export const emailMessages = {
  heading: "Email",
  description:
    "The mail server this instance sends with. While email is off, nothing is sent and nothing else changes.",
  loadFailed: "Could not load the email settings.",
  enabledLabel: "Send email",
  enabledHint: "People who forgot their password can then ask for a link to set a new one.",
  publicUrlMissing:
    "Set DBTABLESKETCH_PUBLIC_URL on the server to turn this on: the links in mails start with it.",
  setByEnvironment: "Set by the environment.",
  hostLabel: "Mail server",
  hostHint: "A host name like smtp.example.com, without a port.",
  portLabel: "Port",
  portHint: "Empty for the usual one.",
  portInvalid: "Enter a port from 1 to 65535.",
  securityLabel: "Security",
  securityNames: {
    starttls: "STARTTLS (usually port 587)",
    tls: "TLS (usually port 465)",
    none: "None (usually port 25)",
  },
  securityHint: "None works only for a mail server without a username.",
  usernameLabel: "Username",
  usernameHint: "Empty for a mail server without signing in.",
  passwordLabel: "Password",
  passwordSaved: "A password is saved. Leave this empty to keep it.",
  passwordAgain:
    "Enter the password again: the saved one is used only for the mail server it was entered for.",
  senderAddressLabel: "Sender address",
  senderAddressHint: "The address the mails come from.",
  senderNameLabel: "Sender name",
  senderNameHint: "Shown beside the address. It can be empty.",
  /** What keeps email that is on from working, by the server's code. */
  problems: {
    host_required: "Email is on, but no mail server is set, so nothing is sent.",
    sender_address_required: "Email is on, but no sender address is set, so nothing is sent.",
    username_required: "Email is on, but the password has no username, so nothing is sent.",
    insecure_sign_in:
      "Email is on, but the username would be sent without security, so nothing is sent.",
    password_required:
      "Email is on, but the password must be entered again, so nothing is sent until then.",
    public_url_required:
      "Email is on, but DBTABLESKETCH_PUBLIC_URL is not set on the server, so nothing is sent.",
  } as Record<string, string>,
  otherProblem: "Email is on, but these settings do not work, so nothing is sent.",
  save: "Save email settings",
  saving: "Saving...",
  saved: "Email settings saved.",
  sendTest: "Send a test email",
  sendingTest: "Sending...",
  testHint: "Goes to your own address, with the saved settings.",
  testNeedsSave: "Save your changes first: the test uses the saved settings.",
  testNeedsEmail: "Turn email on and save first.",
  testNeedsWorkingSettings: "Correct the settings and save first.",
  testSent: (recipient: string) => `The mail server took a test email to ${recipient}.`,
  /** Where sending the test stopped, by the server's name of the step. */
  failedSteps: {
    connect: "The test email was not sent: connecting failed.",
    tls: "The test email was not sent: securing the connection failed.",
    sign_in: "The test email was not sent: signing in failed.",
    send: "The test email was not sent: the mail server did not take it.",
  } as Record<string, string>,
  mailServerReply: (reply: string) => `The mail server replied: ${reply}`,
};
