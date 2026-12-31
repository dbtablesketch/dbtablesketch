<script lang="ts">
  // The invitation page on a server (TM-01.3, TM-06.2, SV-10.2). It takes the token out of the address before it asks
  // the server anything, so no request, history entry or copied address holds it.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import LinkReader from "#lib/features/accounts/link-reader.svelte";
  import { LinkTokenKeeper } from "#lib/features/accounts/link-token.ts";
  import { signOutHere } from "#lib/features/accounts/sign-out-here.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { ProviderClient } from "#lib/server-api/provider-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import InvitationPage from "./invitation-page.svelte";
  import { InvitationState } from "./invitation-state.svelte.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);
  const accountClient = new AccountClient(labels);
  const teamsClient = new TeamsClient(labels);
  const providerClient = new ProviderClient(labels);
  const tokenKeeper = new LinkTokenKeeper("invitation");

  const invitationState = new InvitationState(
    {
      readInvitation: (token) => teamsClient.readInvitation(token),
      currentUser: () => authClient.currentUser(),
      signUp: (details) => teamsClient.signUpWithInvitation(details),
      accept: (token) => teamsClient.acceptInvitation(token),
      readSignInWays: () => authClient.publicInstance(),
      startAtProvider: (token) => providerClient.startWithInvitation(token, resolve("/invite")),
      leaveTo: (address) => window.location.assign(address),
      signOut: async () => void (await signOutHere(authClient, accountClient)),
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
</script>

<LinkReader
  page="/invite"
  onOpen={(token) => void invitationState.open(tokenKeeper.tokenFor(token))}
/>

<InvitationPage {invitationState} {signInHref} appHref={resolve("/")} />
