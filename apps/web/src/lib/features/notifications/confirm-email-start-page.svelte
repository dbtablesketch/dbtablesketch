<script lang="ts">
  // /confirm-email on a server (AC-06.1), signed in or out. The token leaves the address at once and
  // goes to the server in a request's body only; the tab keeps it while the person signs in.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import LinkReader from "#lib/features/accounts/link-reader.svelte";
  import { LinkTokenKeeper } from "#lib/features/accounts/link-token.ts";
  import { signOutHere } from "#lib/features/accounts/sign-out-here.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";

  import ConfirmEmailPage from "./confirm-email-page.svelte";
  import { ConfirmEmailState } from "./confirm-email-state.svelte.ts";

  const accountClient = new AccountClient(messages.accountPages);
  const authClient = new AuthClient(messages.accountPages);
  const tokenKeeper = new LinkTokenKeeper("emailConfirmation");
  const signInHref = `${resolve("/login")}?next=${encodeURIComponent(resolve("/confirm-email"))}`;

  const confirmEmailState = new ConfirmEmailState({
    currentUser: () => authClient.currentUser(),
    confirmEmail: (token) => accountClient.confirmEmail(token),
    signOut: async () => void (await signOutHere(authClient, accountClient)),
    forgetToken: () => tokenKeeper.forget(),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved sign-in page with its query
    onSignedOut: () => void goto(signInHref),
  });
</script>

<LinkReader
  page="/confirm-email"
  onOpen={(token) => void confirmEmailState.open(tokenKeeper.tokenFor(token))}
/>

<ConfirmEmailPage
  {confirmEmailState}
  {signInHref}
  accountHref={resolve("/settings/account")}
  appHref={resolve("/")}
/>
