<script lang="ts">
  // The Assistant section of the instance settings (AI-01, AI-11) in the design preview, each state at
  // an address of its own.
  import { loadPreviewAssistantSettings } from "#lib/features/assistant-settings/load-preview-assistant-settings.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewAssistantSettings !== undefined}
  {#await loadPreviewAssistantSettings() then { default: PreviewAssistantSettings }}
    {#key data.viewName}
      <PreviewAssistantSettings viewName={data.viewName} />
    {/key}
  {/await}
{/if}
