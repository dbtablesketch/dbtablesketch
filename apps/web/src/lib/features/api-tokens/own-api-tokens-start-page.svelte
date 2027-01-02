<script lang="ts">
  // /settings/tokens on a server (AP-01.8). What was typed for a token is kept over the way to the provider
  // and back, and the dialog opens with it again.
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { AccountProviderState } from "#lib/features/accounts/account-provider-state.svelte.ts";
  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { providerSignInMessages, refusalSentence } from "#lib/i18n/provider-sign-in-messages.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { ApiTokensClient } from "#lib/server-api/api-tokens-client.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { ProviderClient } from "#lib/server-api/provider-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { ApiTokenDraftKeeper } from "./api-token-draft.ts";
  import { ApiTokensState } from "./api-tokens-state.svelte.ts";
  import { NewApiTokenState } from "./new-api-token-state.svelte.ts";
  import OwnApiTokens from "./own-api-tokens.svelte";

  const accountLabels = messages.accountPages;
  const session = useSettingsSession();
  const tokensClient = new ApiTokensClient(accountLabels);
  const accountClient = new AccountClient(accountLabels);
  const authClient = new AuthClient(accountLabels);
  const providerClient = new ProviderClient(accountLabels);
  const teamsClient = new TeamsClient(accountLabels);
  const draftKeeper = new ApiTokenDraftKeeper();
  const onSignedOut = () => void goToSignIn();

  const tokensState = new ApiTokensState(
    {
      listTokens: () => tokensClient.listOwnTokens(),
      listTeams: () => teamsClient.listTeams(),
      readApiAccess: () => accountClient.readApiAccess(),
      revokeToken: (tokenId) => tokensClient.revokeOwnToken(tokenId),
      onSignedOut,
    },
    accountLabels.unexpectedAnswer,
  );
  const newTokenState = new NewApiTokenState(
    {
      makeToken: (newToken) => tokensClient.makeToken(newToken),
      onMade: (token) => tokensState.add(token),
      onSignedOut,
    },
    accountLabels,
  );
  const providerState = new AccountProviderState(
    {
      readAccount: () => accountClient.readAccount(),
      readPublicInstance: () => authClient.publicInstance(),
      connect: (currentPassword) => providerClient.connect(currentPassword),
      signInAgain: () => providerClient.signInAgain(resolve("/settings/tokens")),
      disconnect: (currentPassword) => providerClient.disconnect(currentPassword),
      leaveTo: (address) => window.location.assign(address),
      onSignedOut,
    },
    accountLabels,
  );

  onMount(() => void load());

  async function load() {
    const draft = draftKeeper.take(session.user?.id ?? "");
    await Promise.all([tokensState.load(), providerState.load()]);
    if (draft === null || tokensState.view.kind !== "ready") {
      return;
    }
    // A team they are not in any more is no place to choose.
    const isTeamThere = tokensState.teams.some(({ id }) => id === draft.teamId);
    const refusal = refusalSentence(
      providerSignInMessages.accountRefusals,
      page.url.searchParams.get("error"),
      providerState.providerName,
    );
    newTokenState.openWithDraft({ ...draft, teamId: isTeamThere ? draft.teamId : null }, refusal);
  }

  /** Keeps what is typed, never a password, and goes to the provider. */
  async function signInAgain() {
    await providerState.signInAgain(() => {
      draftKeeper.keep({
        userId: session.user?.id ?? "",
        name: newTokenState.name,
        teamId: newTokenState.teamId,
        scope: newTokenState.scope,
        lifetimeInDays: newTokenState.lifetimeInDays,
      });
    });
  }
</script>

<svelte:head>
  <title>
    {apiTokenMessages.heading} | {messages.settingsPages.title} | {messages.appName}
  </title>
</svelte:head>

<OwnApiTokens
  {tokensState}
  {newTokenState}
  {providerState}
  openedAddress={new URL(resolve("/"), window.location.origin).href}
  onSignInAgain={() => void signInAgain()}
/>
