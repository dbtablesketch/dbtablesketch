<script lang="ts">
  // The audit log of the instance (SV-12.7).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.AuditLogStartPage}
  <data.AuditLogStartPage />
{/if}
