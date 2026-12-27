<script lang="ts">
  // The embed of a private diagram (SH-05): Sign in until there is a token, then the canvas and bar of
  // the public embed (SH-03.2). Signed out it says the same for every diagram and names none.
  import { onMount } from "svelte";

  import type { ResolvedPathname } from "$app/types";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { embedMessages } from "#lib/i18n/embed-messages.ts";

  import EmbedView from "./embed-view.svelte";
  import type { PrivateEmbed } from "./private-embed.svelte.ts";
  import SharedMessagePage from "./shared-message-page.svelte";

  type Props = {
    embed: PrivateEmbed;
    /** Where Open in DBTableSketch leads. */
    editorAddress: ResolvedPathname;
  };

  let { embed, editorAddress }: Props = $props();

  const shown = $derived(embed.state);
  const windowText = $derived.by(() => {
    if (shown.kind === "connecting") {
      return embedMessages.windowOpen;
    }
    return shown.kind === "signed_out" && shown.isWindowBlocked ? embedMessages.windowBlocked : "";
  });

  onMount(() => {
    embed.open();
    return () => embed.close();
  });
</script>

<svelte:head>
  {#if shown.kind !== "connected"}
    <title>{embedMessages.pageTitle} | {messages.appName}</title>
  {/if}
</svelte:head>

{#if shown.kind === "connected"}
  {#key shown.token}
    {@const { token } = shown}
    <EmbedView
      readDiagram={(entityTag) => embed.readDiagram(token, entityTag)}
      sharedViewAddress={editorAddress}
    />
  {/key}
{:else if shown.kind === "no_access"}
  <SharedMessagePage title={embedMessages.noAccess} text={embedMessages.noAccessInFrame} />
{:else}
  <SharedMessagePage title={embedMessages.signInTitle}>
    <!-- On the page while it is empty too, so a screen reader hears it change. -->
    <p class="max-w-md text-sm text-muted-foreground empty:-mt-3" role="status">{windowText}</p>
    <Button onclick={() => embed.signIn()}>
      {shown.kind === "connecting" ? embedMessages.showWindow : embedMessages.signIn}
    </Button>
  </SharedMessagePage>
{/if}
