<script lang="ts">
  // Signing in at a provider in the design preview (TM-08.2, TM-08.6, TM-08.8, TM-08.9): the app's own
  // sign-in page and account page on sample answers. Nothing is asked of a server or a provider; the
  // way to the provider leads straight to the state after it.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import AccountPage from "#lib/features/accounts/account-page.svelte";
  import LoginPage from "#lib/features/accounts/login-page.svelte";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { provideSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  import {
    previewAccountFetch,
    previewPhotoAddress,
    previewProviderAddress,
  } from "./preview-sign-in.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const isAccountView = openedView.startsWith("account");
  const isPasswordSignInOn = !["passwords-off", "provider-not-working"].includes(openedView);

  const previewAddress = (state: string) => resolve("/design-preview/sign-in/[[state]]", { state });
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in previewAddress
  const open = (state: string) => goto(previewAddress(state));

  const fetchFunction = previewAccountFetch(openedView);
  const session = provideSettingsSession(new AuthClient(messages.accountPages, fetchFunction));
  if (isAccountView) {
    void session.load();
  }

  const sections = [
    {
      href: previewAddress("account"),
      label: messages.settingsPages.account,
      isCurrent: true,
    },
  ];
</script>

{#if !isAccountView}
  <LoginPage
    publicInstance={{
      isSignUpOpen: false,
      isEmailOn: false,
      providerName: openedView === "provider-not-working" ? null : "Example",
      isPasswordSignInOn,
    }}
    isPlaygroundOpen={false}
    next={null}
    providerHref={previewAddress("account-connected")}
    refusalCode={openedView === "refused" ? "no_account" : null}
    isPasswordChanged={false}
    providerSignOut={openedView === "signed-out"
      ? { providerName: "Example", address: previewAddress("provider") }
      : null}
    signIn={async () => {
      throw new AuthRequestError({
        code: "invalid_credentials",
        message: "Email or password is incorrect.",
        status: 401,
      });
    }}
    onSignedIn={() => {}}
  />
{:else}
  <SettingsFrame {sections}>
    {#if session.status === "ready"}
      <AccountPage
        refusalCode={openedView === "account-refused" ? "identity_in_use" : null}
        ownAddress={previewAddress(openedView)}
        leaveTo={(address) =>
          void open(
            address === previewProviderAddress.connect
              ? "account-connected"
              : "account-signed-in-again",
          )}
        onSignedOut={() => open("signed-out")}
        onSessionEnded={() => open("provider")}
        {fetchFunction}
        addressOfPhoto={previewPhotoAddress}
      />
    {/if}
  </SettingsFrame>
{/if}
