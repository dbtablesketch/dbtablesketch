<script lang="ts">
  // What the window of a private embed says (SH-05.3): mostly for a moment, before it closes.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import { embedMessages } from "#lib/i18n/embed-messages.ts";

  import type { ConnectEmbed } from "./connect-embed.svelte.ts";

  type Props = { connection: ConnectEmbed; onClose: () => void };

  let { connection, onClose }: Props = $props();

  const labels = embedMessages.window;
  const shown = $derived(connection.state);
  const words = $derived.by((): { title: string; text: string } => {
    switch (shown.kind) {
      case "connecting":
        return { title: labels.connectingTitle, text: labels.connectingText };
      case "connected":
        return { title: labels.connectedTitle, text: labels.connectedText };
      case "no_access":
        return { title: embedMessages.noAccess, text: labels.noAccessText };
      case "opened_alone":
        return { title: labels.openedAloneTitle, text: labels.openedAloneText };
      case "not_connected":
        return { title: labels.notConnectedTitle, text: shown.reason };
    }
  });
</script>

<AccountPageFrame title={words.title} description={words.text}>
  {#if shown.kind === "connecting"}
    <LoaderCircleIcon aria-hidden="true" class="mx-auto size-6 animate-spin" />
  {:else if shown.kind === "opened_alone"}
    <Button class="w-full" variant="outline" href={resolve("/")}>{labels.startPage}</Button>
  {:else if shown.kind === "not_connected"}
    <Button class="w-full" onclick={() => void connection.connect()}>{labels.tryAgain}</Button>
  {:else}
    <Button class="w-full" variant="outline" onclick={onClose}>{labels.close}</Button>
  {/if}
</AccountPageFrame>
