<script lang="ts">
  // The page that asks for a reset link (AC-05.1), signed out or in.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.ForgotPasswordStartPage}
  <data.ForgotPasswordStartPage />
{/if}
