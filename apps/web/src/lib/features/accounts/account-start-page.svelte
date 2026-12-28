<script lang="ts">
  // /settings/account on a server.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";

  import AccountPage from "./account-page.svelte";
</script>

<AccountPage
  refusalCode={page.url.searchParams.get("error")}
  ownAddress={resolve("/settings/account")}
  leaveTo={(address) => window.location.assign(address)}
  onSignedOut={async (providerSignOut) => {
    await goto(resolve("/login"), {
      replaceState: true,
      state: providerSignOut === null ? {} : { providerSignOut },
    });
  }}
  onSessionEnded={goToSignIn}
/>
