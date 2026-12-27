<script lang="ts">
  // The groups of one team (TM-05.6), made anew for another team.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.TeamGroupsStartPage}
  {#key data.teamId}
    <data.TeamGroupsStartPage teamId={data.teamId} />
  {/key}
{/if}
