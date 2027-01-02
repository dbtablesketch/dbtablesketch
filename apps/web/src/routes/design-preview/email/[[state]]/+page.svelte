<script lang="ts">
  // The Email section of the instance settings (SV-11) in the design preview, each state at an
  // address of its own.
  import { loadPreviewEmail } from "#lib/features/settings/load-preview-email.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewEmail !== undefined}
  {#await loadPreviewEmail() then { default: PreviewEmail }}
    {#key data.viewName}
      <PreviewEmail viewName={data.viewName} />
    {/key}
  {/await}
{/if}
