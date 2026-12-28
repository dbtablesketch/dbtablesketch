<script lang="ts">
  // The sign-in page (SV-04.1, TM-08.2).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.LoginStartPage}
  <data.LoginStartPage />
{/if}
