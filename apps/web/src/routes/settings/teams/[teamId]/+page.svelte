<script lang="ts">
  // One team's settings (TM-02.6), made anew for another team.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.TeamSettingsStartPage}
  {#key data.teamId}
    <data.TeamSettingsStartPage teamId={data.teamId} />
  {/key}
{/if}
