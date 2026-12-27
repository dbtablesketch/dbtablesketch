<script lang="ts">
  // The page a confirmation mail's link opens (AC-06.1), signed out or in.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.ConfirmEmailStartPage}
  <data.ConfirmEmailStartPage />
{/if}
