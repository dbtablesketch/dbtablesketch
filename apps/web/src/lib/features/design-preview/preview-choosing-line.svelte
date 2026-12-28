<!-- The line over the preview's canvas while an object is chosen for a discussion (DS-05.3). -->
<script lang="ts">
  import type { AttachMode } from "#lib/features/discussions/attach-mode.svelte.ts";
  import ChoosingLine from "#lib/features/discussions/choosing-line.svelte";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { findInPreview } from "./preview-discussions.ts";

  let { attachMode, level }: { attachMode: AttachMode; level: AccessLevel } = $props();

  const diagram = usePreviewDiagram();
</script>

<ChoosingLine
  {attachMode}
  findObject={(kind, objectId) => findInPreview(diagram, kind, objectId)}
  mayWrite={level !== "view"}
/>
