<script lang="ts">
  // The invitation page in the design preview (TM-01.3, TM-06.2): the app's own page and state on a sample
  // invitation. Its buttons work, but nothing is asked of a server and nothing is kept.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import InvitationPage from "#lib/features/teams/invitation-page.svelte";
  import { InvitationState } from "#lib/features/teams/invitation-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { AuthUser } from "#lib/server-api/auth-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  import {
    previewInvitationOf,
    previewSignedInEmails,
    type PreviewInvitationName,
  } from "./preview-invitation-views.ts";

  let { viewName }: { viewName: PreviewInvitationName } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const invitation = previewInvitationOf(openedView);

  const userWith = (email: string): AuthUser => ({
    id: "preview-user",
    name: "Bea Member",
    email,
    role: "member",
  });

  const leave = () => void goto(resolve("/"));

  const invitationState = new InvitationState(
    {
      readInvitation: async () => {
        if (openedView === "not-found") {
          throw new AuthRequestError({ code: "invitation_not_found", message: "", status: 404 });
        }
        return invitation;
      },
      currentUser: async () => {
        const email = previewSignedInEmails[openedView];
        return email === null ? null : userWith(email);
      },
      signUp: async () => userWith(invitation.email),
      accept: async () => {
        if (invitation.kind === "instance") {
          throw new AuthRequestError({ code: "invitation_not_found", message: "", status: 404 });
        }
        return invitation.kind === "team"
          ? {
              kind: "team",
              id: "preview-team",
              name: invitation.teamName,
              role: invitation.role,
            }
          : {
              kind: "diagram",
              id: "online-shop",
              name: invitation.diagramName,
              level: invitation.level,
            };
      },
      readSignInWays: async () => ({
        providerName: openedView.startsWith("provider") ? "Example" : null,
        isPasswordSignInOn: openedView !== "provider-passwords-off",
      }),
      startAtProvider: async () => signInHref,
      // The state after signing in there.
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved preview
      leaveTo: (address) => void goto(address),
      signOut: async () => {},
      forgetToken: () => {},
      onAccepted: ({ kind }) => {
        if (kind === "diagram") {
          // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved preview with its query
          void goto(`${resolve("/d/[id]", { id: "online-shop" })}?show=can-comment`);
        } else {
          leave();
        }
      },
      onAccountCreated: leave,
      onDeclined: leave,
    },
    messages.accountPages,
  );
  void invitationState.open("preview");

  const signInHref = resolve("/design-preview/invitation/[[state]]", {
    state: invitation.kind === "diagram" ? "diagram-signed-in" : "signed-in",
  });
</script>

<InvitationPage {invitationState} {signInHref} appHref={resolve("/")} />
