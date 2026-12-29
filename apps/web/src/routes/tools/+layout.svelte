<script lang="ts">
  // Every tools page (IM-12), in both builds, offers an agent in the person's browser its tools
  // (MC-08.1). The design preview shows the same pages without this layout: it opens nothing.
  import type { Snippet } from "svelte";

  import { offerAgentTools } from "#lib/features/agent-tools/load-agent-tools.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  offerAgentTools({ name: "tools", place: useDiagramPlace(), handOff: useOpenedFileHandOff() });
</script>

{@render children()}
