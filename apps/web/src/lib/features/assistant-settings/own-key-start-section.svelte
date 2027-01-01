<script lang="ts">
  // The section of a person's own AI key in their settings on a server, with its requests. While the admin
  // allows no own keys it is there only for whoever has one to delete (AI-13.5, AI-13.6).
  import { onMount, tick } from "svelte";

  import { page } from "$app/state";

  import { ownKeySectionId } from "#lib/features/assistant/own-key-settings-address.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { OwnAiKeyClient } from "#lib/server-api/own-ai-key-client.ts";

  import OwnKeySection from "./own-key-section.svelte";
  import { OwnKeyState } from "./own-key-state.svelte.ts";

  const keyClient = new OwnAiKeyClient(messages.accountPages);
  const keyState = new OwnKeyState(
    {
      readSettings: () => keyClient.readSettings(),
      saveSettings: (save) => keyClient.saveSettings(save),
      deleteKey: () => keyClient.deleteKey(),
      sendTestRequest: () => keyClient.sendTestRequest(),
    },
    messages.accountPages.unexpectedAnswer,
  );

  let section = $state<ReturnType<typeof OwnKeySection> | null>(null);
  /** Nothing is shown before it is known whether there is anything to show. */
  let hasAsked = $state(false);

  onMount(async () => {
    await keyState.load();
    hasAsked = true;
    if (page.url.hash === `#${ownKeySectionId}`) {
      await tick();
      section?.focus();
    }
  });
</script>

{#if hasAsked && !keyState.hasNothingToShow}
  <OwnKeySection bind:this={section} {keyState} />
{/if}
