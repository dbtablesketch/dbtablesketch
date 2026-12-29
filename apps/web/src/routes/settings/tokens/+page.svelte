<script lang="ts">
  // One's own API tokens (/settings/tokens, AP-01.8).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.OwnApiTokensStartPage}
  <data.OwnApiTokensStartPage />
{/if}
