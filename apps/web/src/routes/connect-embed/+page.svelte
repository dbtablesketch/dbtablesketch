<script lang="ts">
  // The window that signs in for the embed of a private diagram (SH-05.3). No site may frame it.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.ConnectEmbedPage}
  <data.ConnectEmbedPage />
{/if}
