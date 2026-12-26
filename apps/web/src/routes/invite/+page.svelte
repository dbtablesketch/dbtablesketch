<script lang="ts">
  // The page an invitation's link opens (TM-01.3), signed out or in.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.InvitationStartPage}
  <data.InvitationStartPage />
{/if}
