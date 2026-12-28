<script lang="ts">
  // The Single sign-on section of the instance settings (TM-08.1, TM-08.8) in the design preview, each
  // state at an address of its own.
  import { loadPreviewSingleSignOn } from "#lib/features/settings/load-single-sign-on.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewSingleSignOn !== undefined}
  {#await loadPreviewSingleSignOn() then { default: PreviewSingleSignOn }}
    {#key data.viewName}
      <PreviewSingleSignOn viewName={data.viewName} />
    {/key}
  {/await}
{/if}
