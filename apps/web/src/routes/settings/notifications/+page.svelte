<script lang="ts">
  // The notifications section (/settings/notifications, AC-06.5).
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if data.NotificationSettingsStartPage}
  <data.NotificationSettingsStartPage />
{/if}
