<script lang="ts">
  // The audit log of one team (SV-12.7), made anew for another team.
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.AuditLogStartPage}
  {#key data.teamId}
    <data.AuditLogStartPage teamId={data.teamId} />
  {/key}
{/if}
