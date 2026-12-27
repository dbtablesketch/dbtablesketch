<script lang="ts">
  // The password reset's two pages (AC-05) in the design preview, each state at an address of its own.
  import { loadPreviewPasswordReset } from "#lib/features/accounts/load-password-reset-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewPasswordReset !== undefined}
  {#await loadPreviewPasswordReset() then { default: PreviewPasswordReset }}
    {#key data.viewName}
      <PreviewPasswordReset viewName={data.viewName} />
    {/key}
  {/await}
{/if}
