<script lang="ts">
  // The embed of a private diagram (SH-05), which another site may frame (SH-03.3): nothing but the
  // embed may ever show under it.
  import type { PageProps } from "./$types";

  let { data, params }: PageProps = $props();
</script>

{#if data.PrivateEmbedPage}
  {#key params.diagramId}
    <data.PrivateEmbedPage diagramId={params.diagramId} />
  {/key}
{/if}
