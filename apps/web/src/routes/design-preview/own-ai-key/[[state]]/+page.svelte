<script lang="ts">
  // A person's own AI key in their settings (AI-13) in the design preview, each state at an address of
  // its own.
  import { loadPreviewOwnAiKey } from "#lib/features/assistant-settings/load-own-ai-key.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewOwnAiKey !== undefined}
  {#await loadPreviewOwnAiKey() then { default: PreviewOwnAiKey }}
    {#key data.viewName}
      <PreviewOwnAiKey viewName={data.viewName} />
    {/key}
  {/await}
{/if}
