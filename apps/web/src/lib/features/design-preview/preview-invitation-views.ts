// The invitation page's states in the design preview (TM-01.3, TM-06.2), one address each.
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

/** The email that is signed in when a state opens; null when nobody is. */
export const previewSignedInEmails = {
  "signed-out": null,
  "signed-in": previewInvitation.email,
  "other-account": "ada@example.com",
  "not-found": null,
  "sign-up-closed": null,
  "diagram-signed-out": null,
  "diagram-signed-in": previewInvitation.email,
} satisfies Record<string, string | null>;

export type PreviewInvitationName = keyof typeof previewSignedInEmails;

/** What the state's invitation is about. */
export function previewInvitationOf(viewName: PreviewInvitationName): OpenedInvitation {
  const isToDiagram = viewName === "diagram-signed-out" || viewName === "diagram-signed-in";
  return {
    ...(isToDiagram ? previewDiagramInvitation : previewInvitation),
    canCreateAccount: viewName !== "sign-up-closed",
  };
}
