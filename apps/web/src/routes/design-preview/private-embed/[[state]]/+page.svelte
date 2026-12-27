<script lang="ts">
  // The embed of a private diagram (SH-05) and the window that signs in for it in the design preview,
  // each state at an address of its own.
  import { loadPreviewPrivateEmbed } from "#lib/features/sharing/load-private-embed.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewPrivateEmbed !== undefined}
  {#await loadPreviewPrivateEmbed() then { default: PreviewPrivateEmbed }}
    {#key data.viewName}
      <PreviewPrivateEmbed viewName={data.viewName} />
    {/key}
  {/await}
{/if}
