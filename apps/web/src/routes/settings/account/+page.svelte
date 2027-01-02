<script lang="ts">
  // The signed-in user's own settings (AC-01.5 to AC-01.8).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.AccountStartPage}
  <data.AccountStartPage />
{/if}
