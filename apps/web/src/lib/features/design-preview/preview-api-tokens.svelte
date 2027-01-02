<script lang="ts">
  // The page about API tokens in the design preview (AP-01.8): the app's own page and states on sample
  // answers. Nothing is asked of a server, and the token it shows opens nothing.
  import { resolve } from "$app/paths";

  import { AccountProviderState } from "#lib/features/accounts/account-provider-state.svelte.ts";
  import { ApiTokensState } from "#lib/features/api-tokens/api-tokens-state.svelte.ts";
  import { NewApiTokenState } from "#lib/features/api-tokens/new-api-token-state.svelte.ts";
  import OwnApiTokens from "#lib/features/api-tokens/own-api-tokens.svelte";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const accountLabels = messages.accountPages;
  const hasPassword = openedView !== "new-sign-in-again";
  const dayMilliseconds = 24 * 60 * 60 * 1000;
  const daysFromNow = (days: number) => new Date(Date.now() + days * dayMilliseconds).toISOString();

  const sampleTokens: ApiToken[] = [
    {
      id: "nightly-report",
      name: "Nightly report",
      teamId: "online-shop",
      scope: "read",
      lastCharacters: "9f3c",
      createdAt: daysFromNow(-10),
      expiresAt: daysFromNow(80),
      lastUsedAt: daysFromNow(-0.5),
    },
    {
      id: "wiki",
      name: "Wiki page of our databases",
      teamId: null,
      scope: "read_write",
      lastCharacters: "07be",
      createdAt: daysFromNow(-3),
      expiresAt: daysFromNow(362),
      lastUsedAt: null,
    },
    {
      id: "old-laptop",
      name: "Old laptop",
      teamId: null,
      scope: "read",
      lastCharacters: "51d2",
      createdAt: daysFromNow(-35),
      expiresAt: daysFromNow(-5),
      lastUsedAt: daysFromNow(-9),
    },
  ];

  const tokensState = new ApiTokensState(
    {
      listTokens: async () => {
        if (openedView === "failed") {
          throw new AuthRequestError({
            code: "unreachable",
            message: accountLabels.unreachable,
            status: 0,
          });
        }
        return openedView === "empty" ? [] : sampleTokens;
      },
      listTeams: async () => [
        { id: "online-shop", name: "Online shop", role: "owner" },
        { id: "support-tools", name: "Support tools", role: "member" },
      ],
      readApiAccess: async () => ({
        isOpen: openedView !== "closed",
        publicUrl: "https://diagrams.example.com",
      }),
      revokeToken: async () => undefined,
      onSignedOut: () => undefined,
    },
    accountLabels.unexpectedAnswer,
  );
  const newTokenState = new NewApiTokenState(
    {
      makeToken: async (newToken) => {
        if (openedView === "new-refused") {
          throw new AuthRequestError({
            code: "wrong_password",
            message: "This is not your current password.",
            status: 422,
          });
        }
        if (openedView === "new-sign-in-again") {
          throw new AuthRequestError({ code: "sign_in_again", message: "", status: 403 });
        }
        return {
          // Built here, so no scanner takes it for a real one.
          text: `dbts_pat_${"0123456789abcdef".repeat(4)}`,
          stored: {
            id: `made-${Date.now()}`,
            name: newToken.name,
            teamId: newToken.teamId,
            scope: newToken.scope,
            lastCharacters: "cdef",
            createdAt: daysFromNow(0),
            expiresAt: daysFromNow(newToken.lifetimeInDays),
            lastUsedAt: null,
          },
        };
      },
      onMade: (token) => tokensState.add(token),
      onSignedOut: () => undefined,
    },
    accountLabels,
  );
  const providerState = new AccountProviderState(
    {
      readAccount: async () => ({
        id: "ada",
        name: "Ada Admin",
        email: "ada@example.com",
        role: "member",
        email_confirmed: true,
        has_password: hasPassword,
        provider_connected: !hasPassword,
        teams_from_provider: [],
      }),
      readPublicInstance: async () => ({ providerName: "Example", isPasswordSignInOn: true }),
      connect: async () => "",
      signInAgain: async () => "",
      disconnect: async () => undefined,
      leaveTo: () => undefined,
      onSignedOut: () => undefined,
    },
    accountLabels,
  );
  void openView();

  async function openView() {
    await Promise.all([tokensState.load(), providerState.load()]);
    if (openedView === "revoke") {
      tokensState.revocation.ask(sampleTokens[0] as ApiToken);
    } else if (openedView === "made" || openedView.startsWith("new")) {
      newTokenState.open();
      if (openedView !== "new") {
        newTokenState.name = "Backup script";
        await newTokenState.make(hasPassword);
      }
    }
  }

  const sections = [
    {
      href: resolve("/design-preview/sign-in/[[state]]", { state: "account" }),
      label: messages.settingsPages.account,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/teams/[[state]]", { state: "list" }),
      label: messages.teamSettings.teams,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/tokens/[[state]]", { state: "list" }),
      label: apiTokenMessages.heading,
      isCurrent: true,
    },
  ];
</script>

<SettingsFrame {sections}>
  <OwnApiTokens
    {tokensState}
    {newTokenState}
    {providerState}
    openedAddress="https://diagrams.example.com"
    onSignInAgain={() => void providerState.signInAgain(() => undefined)}
  />
</SettingsFrame>
