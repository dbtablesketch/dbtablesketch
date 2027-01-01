<script lang="ts">
  // /settings/account on a server.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { forgetAssistantChats } from "#lib/features/assistant/forget-chats.ts";
  import OwnKeyStartSection from "#lib/features/assistant-settings/own-key-start-section.svelte";
  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";

  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";

  import AccountPage from "./account-page.svelte";

  const session = useSettingsSession();
</script>

<AccountPage
  refusalCode={page.url.searchParams.get("error")}
  ownAddress={resolve("/settings/account")}
  leaveTo={(address) => window.location.assign(address)}
  onSignedOut={async (providerSignOut) => {
    if (session.user !== null) {
      await forgetAssistantChats?.ofAccount(session.user.id);
    }
    await goto(resolve("/login"), {
      replaceState: true,
      state: providerSignOut === null ? {} : { providerSignOut },
    });
  }}
  onSessionEnded={goToSignIn}
>
  {#snippet ownKeySection()}
    <OwnKeyStartSection />
  {/snippet}
</AccountPage>
