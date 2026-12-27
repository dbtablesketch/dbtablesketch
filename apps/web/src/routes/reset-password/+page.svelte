<script lang="ts">
  // The page a reset mail's link opens (AC-05.5), signed out or in.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.ResetPasswordStartPage}
  <data.ResetPasswordStartPage />
{/if}
