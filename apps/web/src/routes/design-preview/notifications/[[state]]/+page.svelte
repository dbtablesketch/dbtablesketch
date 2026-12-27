<script lang="ts">
  // The pages about a person's emails (AC-06) in the design preview, each state at an address of its own.
  import { loadPreviewNotifications } from "#lib/features/notifications/load-notification-pages.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewNotifications !== undefined}
  {#await loadPreviewNotifications() then { default: PreviewNotifications }}
    {#key data.viewName}
      <PreviewNotifications viewName={data.viewName} />
    {/key}
  {/await}
{/if}
