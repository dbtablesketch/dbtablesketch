<script lang="ts">
  // The invitation page on a server (TM-01.3, TM-06.2, SV-10.2). It takes the token out of the address before it asks
  // the server anything, so no request, history entry or copied address holds it.
  import { afterNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import InvitationPage from "./invitation-page.svelte";
  import { InvitationState } from "./invitation-state.svelte.ts";
  import { InvitationTokenKeeper } from "./invitation-token.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);
  const accountClient = new AccountClient(labels);
  const teamsClient = new TeamsClient(labels);
  const tokenKeeper = new InvitationTokenKeeper();

  const invitationState = new InvitationState(
    {
      readInvitation: (token) => teamsClient.readInvitation(token),
      currentUser: () => authClient.currentUser(),
      signUp: (details) => teamsClient.signUpWithInvitation(details),
      accept: (token) => teamsClient.acceptInvitation(token),
      signOut: () => accountClient.signOut(),
      forgetToken: () => tokenKeeper.forget(),
      onAccepted: (accepted) => {
        if (accepted.kind === "diagram") {
          void goto(resolve("/d/[id]", { id: accepted.id }), { replaceState: true });
          return;
        }
        toast.success(messages.invitationPage.joined(accepted.name));
        // The dashboard's place is this team (DM-06.1).
        // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved start page with its query
        void goto(`${resolve("/")}?team=${encodeURIComponent(accepted.id)}`, {
          replaceState: true,
        });
      },
      onAccountCreated: () => void goto(resolve("/"), { replaceState: true }),
      onDeclined: (isSignedIn) => {
        void goto(isSignedIn ? resolve("/") : resolve("/login"), { replaceState: true });
      },
    },
    labels,
  );

  const signInHref = `${resolve("/login")}?next=${encodeURIComponent(resolve("/invite"))}`;

  let isInvitationOpened = false;

  function openLink() {
    const { hash } = window.location;
    if (hash !== "") {
      isInvitationOpened = true;
      void invitationState.open(tokenKeeper.tokenFor(hash));
      // Not SvelteKit's `replaceState`: that keeps the page's old address, and so the token, in the
      // history entry. This runs `openLink` again, without a hash.
      void goto(resolve("/invite"), { replaceState: true, reset: false });
    } else if (!isInvitationOpened) {
      isInvitationOpened = true;
      void invitationState.open(tokenKeeper.tokenFor(""));
    }
  }

  afterNavigate(openLink);

  /** Another link pasted into the address of the open page changes only what follows the `#`. */
  function openPastedLink() {
    if (window.location.hash !== "") {
      openLink();
    }
  }
</script>

<svelte:window onhashchange={openPastedLink} />

<InvitationPage {invitationState} {signInHref} appHref={resolve("/")} />
