<script lang="ts">
  // The page the last link of a notification opens (AC-06.6), signed out or in.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.UnsubscribeStartPage}
  <data.UnsubscribeStartPage />
{/if}
