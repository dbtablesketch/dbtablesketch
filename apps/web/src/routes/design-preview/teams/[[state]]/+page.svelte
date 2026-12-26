<script lang="ts">
  // The team pages (TM-02.6) in the design preview, each state at an address of its own.
  import { loadPreviewTeams } from "#lib/features/teams/load-team-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewTeams !== undefined}
  {#await loadPreviewTeams() then { default: PreviewTeams }}
    {#key data.viewName}
      <PreviewTeams viewName={data.viewName} />
    {/key}
  {/await}
{/if}
