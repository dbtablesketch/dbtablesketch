<script lang="ts">
  // The sign-in page and the account page with a provider (TM-08) in the design preview, each state at
  // an address of its own.
  import { loadPreviewSignIn } from "#lib/features/accounts/load-sign-in-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewSignIn !== undefined}
  {#await loadPreviewSignIn() then { default: PreviewSignIn }}
    {#key data.viewName}
      <PreviewSignIn viewName={data.viewName} />
    {/key}
  {/await}
{/if}
