<script lang="ts">
  // The teams of the signed-in user (TM-01.1).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.TeamListStartPage}
  <data.TeamListStartPage />
{/if}
