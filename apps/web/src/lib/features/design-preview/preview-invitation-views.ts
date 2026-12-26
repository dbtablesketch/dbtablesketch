// The invitation page's states in the design preview (TM-01.3), one address each.
import type { OpenedInvitation } from "#lib/server-api/teams-client.ts";

export const previewInvitation: OpenedInvitation = {
  teamName: "Online shop",
  inviterName: "Ada Admin",
  role: "member",
  email: "bea@example.com",
  canCreateAccount: true,
};

/** The email that is signed in when a state opens; null when nobody is. */
export const previewSignedInEmails = {
  "signed-out": null,
  "signed-in": previewInvitation.email,
  "other-account": "ada@example.com",
  "not-found": null,
  "sign-up-closed": null,
} satisfies Record<string, string | null>;

export type PreviewInvitationName = keyof typeof previewSignedInEmails;
