// The invitation page's states in the design preview (TM-01.3, TM-06.2, SV-10.2), one address each.
import type { OpenedInvitation } from "#lib/server-api/teams-client.ts";

export const previewInvitation: OpenedInvitation = {
  kind: "team",
  teamName: "Online shop",
  inviterName: "Ada Admin",
  role: "member",
  email: "bea@example.com",
  canCreateAccount: true,
};

const previewDiagramInvitation: OpenedInvitation = {
  kind: "diagram",
  diagramName: "Online shop",
  inviterName: "Ada Admin",
  level: "comment",
  email: previewInvitation.email,
  canCreateAccount: true,
};

const previewInstanceInvitation: OpenedInvitation = {
  kind: "instance",
  inviterName: "Ada Admin",
  email: previewInvitation.email,
  canCreateAccount: true,
};

/** The email that is signed in when a state opens; null when nobody is. */
export const previewSignedInEmails = {
  "signed-out": null,
  "signed-in": previewInvitation.email,
  "other-account": "ada@example.com",
  "not-found": null,
  "sign-up-closed": null,
  "diagram-signed-out": null,
  "diagram-signed-in": previewInvitation.email,
  "instance-signed-out": null,
  "instance-signed-in": previewInvitation.email,
  "instance-other-account": "ada@example.com",
  provider: null,
  "provider-passwords-off": null,
} satisfies Record<string, string | null>;

export type PreviewInvitationName = keyof typeof previewSignedInEmails;

/** What the state's invitation is about. */
export function previewInvitationOf(viewName: PreviewInvitationName): OpenedInvitation {
  if (viewName.startsWith("instance-")) {
    return previewInstanceInvitation;
  }
  return {
    ...(viewName.startsWith("diagram-") ? previewDiagramInvitation : previewInvitation),
    canCreateAccount: !["sign-up-closed", "provider-passwords-off"].includes(viewName),
  };
}
