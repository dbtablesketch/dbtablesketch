<script lang="ts">
  // The invitation page (TM-01.3) in the design preview, each state at an address of its own.
  import { loadPreviewInvitation } from "#lib/features/teams/load-invitation-page.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewInvitation !== undefined}
  {#await loadPreviewInvitation() then { default: PreviewInvitation }}
    {#key data.viewName}
      <PreviewInvitation viewName={data.viewName} />
    {/key}
  {/await}
{/if}
