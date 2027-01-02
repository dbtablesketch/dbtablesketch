<script lang="ts">
  // The audit logs (SV-12.7) in the design preview, each state at an address of its own. A filter that
  // leaves nothing is /design-preview/audit/team?until=2020-01-01.
  import { loadPreviewAudit } from "#lib/features/audit/load-audit-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewAudit !== undefined}
  {#await loadPreviewAudit() then { default: PreviewAudit }}
    {#key data.viewName}
      <PreviewAudit viewName={data.viewName} />
    {/key}
  {/await}
{/if}
