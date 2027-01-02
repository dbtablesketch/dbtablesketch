<script lang="ts">
  // The dashboard's places (DM-06) and folders (DM-02) in the design preview, each state at an address of its own.
  import { loadPreviewPlaces } from "#lib/features/dashboard/load-preview-places.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewPlaces !== undefined}
  {#await loadPreviewPlaces() then { default: PreviewPlaces }}
    {#key data.viewName}
      <PreviewPlaces viewName={data.viewName} />
    {/key}
  {/await}
{/if}
