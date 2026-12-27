<script lang="ts">
  // The accounts of an instance (SV-10) in the design preview, each state at an address of its own.
  import { loadPreviewUsers } from "#lib/features/users/load-users-page.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewUsers !== undefined}
  {#await loadPreviewUsers() then { default: PreviewUsers }}
    {#key data.viewName}
      <PreviewUsers viewName={data.viewName} />
    {/key}
  {/await}
{/if}
