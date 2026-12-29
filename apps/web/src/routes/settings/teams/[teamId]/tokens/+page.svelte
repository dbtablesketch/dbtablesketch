<script lang="ts">
  // The API tokens that open one team (AP-01.8), made anew for another team.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.TeamApiTokensStartPage}
  {#key data.teamId}
    <data.TeamApiTokensStartPage teamId={data.teamId} />
  {/key}
{/if}
