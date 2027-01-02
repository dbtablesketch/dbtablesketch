<script lang="ts">
  // The prompts for an AI chat (AL-01), in both builds; on a server it opens without signing in.
  import { resolve } from "$app/paths";

  import AiPromptsPage from "#lib/features/tools/ai-prompts-page.svelte";
</script>

<AiPromptsPage
  toolsHref={resolve("/tools")}
  appAddress={new URL(resolve("/"), location.origin).href}
/>
