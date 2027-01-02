<script lang="ts">
  // The accounts of the instance (SV-10).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.UsersStartPage}
  <data.UsersStartPage />
{/if}
