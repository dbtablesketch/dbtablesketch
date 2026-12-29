<script lang="ts">
  // The page about API tokens (AP-01.8) in the design preview, each state at an address of its own.
  import { loadPreviewApiTokens } from "#lib/features/api-tokens/load-api-token-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewApiTokens !== undefined}
  {#await loadPreviewApiTokens() then { default: PreviewApiTokens }}
    {#key data.viewName}
      <PreviewApiTokens viewName={data.viewName} />
    {/key}
  {/await}
{/if}
