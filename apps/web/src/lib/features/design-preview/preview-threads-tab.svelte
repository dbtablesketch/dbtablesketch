<!-- The Threads tab on the preview's diagram (DS-12.5): the panel of the discussions with the threads. -->
<script lang="ts">
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import DiscussionsPanel from "#lib/features/discussions/discussions-panel.svelte";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewCanvasThreads } from "./preview-canvas-threads.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { findInPreview } from "./preview-discussions.ts";

  type Props = {
    threads: PreviewCanvasThreads;
    now: Date;
    onCopyLink: (threadId: string) => void;
  };

  let { threads, now, onCopyLink }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
</script>

<DiscussionsPanel
  discussions={threads.state}
  words={canvasThreadMessages.words}
  isOfCanvasThreads
  reader={threads.reader}
  findObject={(kind, objectId) => findInPreview(diagram, kind, objectId)}
  {now}
  unreadCount={threads.unreadCount}
  newThreadAnchor={() => ({ kind: "diagram" })}
  onShowOnCanvas={(_anchor, threadId) =>
    void withCanvasShown(editor, () => threads.askToShowPin(threadId))}
  onConnect={(thread) => threads.pinMoves.startConnecting(thread)}
  onDetach={(thread) => threads.pinMoves.disconnect(thread.id)}
  {onCopyLink}
/>
