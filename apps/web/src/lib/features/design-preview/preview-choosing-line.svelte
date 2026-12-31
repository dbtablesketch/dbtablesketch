<!--
  The line over the preview's canvas while an object is chosen for a discussion (DS-05.3), or a table or a
  group for a pin (DS-13.3).
-->
<script lang="ts">
  import type { PinMoves } from "#lib/features/canvas-threads/move-pin.svelte.ts";
  import type { AttachMode } from "#lib/features/discussions/attach-mode.svelte.ts";
  import ChoosingLine from "#lib/features/discussions/choosing-line.svelte";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { findInPreview } from "./preview-discussions.ts";

  type Props = {
    attachMode: AttachMode;
    level: AccessLevel;
    /** What connects the pin, when something is chosen for one. */
    pinMoves?: PinMoves | undefined;
  };

  let { attachMode, level, pinMoves }: Props = $props();

  const diagram = usePreviewDiagram();
</script>

<ChoosingLine
  {attachMode}
  {pinMoves}
  words={pinMoves && canvasThreadMessages.words}
  findObject={(kind, objectId) => findInPreview(diagram, kind, objectId)}
  mayWrite={level !== "view"}
/>
