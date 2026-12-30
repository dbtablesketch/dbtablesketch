<script lang="ts">
  // The photo on the account page (AC-07) in the design preview, each state at an address of its own.
  import { loadPreviewProfilePhoto } from "#lib/features/accounts/load-profile-photo-preview.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewProfilePhoto !== undefined}
  {#await loadPreviewProfilePhoto() then { default: PreviewProfilePhoto }}
    {#key data.viewName}
      <PreviewProfilePhoto viewName={data.viewName} />
    {/key}
  {/await}
{/if}
