<!--
  The Threads tab of the editor's right panel (DS-12.5): the panel of the discussions with the threads
  that have a pin. They begin on the canvas, so it has no button for a new one.
-->
<script lang="ts">
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import LoadedPanel from "#lib/features/discussions/loaded-panel.svelte";
  import type { OpenedDiscussions } from "#lib/features/discussions/open-discussions.ts";
  import { canvasThreadCommandMessages } from "#lib/i18n/canvas-thread-command-messages.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** How often the diagram was opened here: what is new meanwhile is read with it. */
    openCount: number;
  };

  let { discussions, openCount }: Props = $props();
</script>

{#snippet panel({ DiscussionsPanel, userId, copyLink, ...opened }: OpenedDiscussions, now: Date)}
  <DiscussionsPanel
    discussions={opened.canvasThreads}
    words={opened.canvasThreadWords}
    isOfCanvasThreads
    reader={{ userId, level: discussions.level }}
    findObject={(kind, objectId) => discussions.findObject(kind, objectId)}
    {now}
    unreadCount={discussions.summary.unreadCanvasThreadCount}
    {openCount}
    end={discussions.end}
    newThreadAnchor={() => null}
    onShowOnCanvas={(_anchor, threadId) => discussions.openCanvasThread.showPin(threadId)}
    onConnect={(thread) => discussions.pinMoves.startConnecting(thread)}
    onDetach={(thread) => discussions.pinMoves.disconnect(thread.id)}
    onCopyLink={(threadId) => void copyLink(threadId)}
  />
{/snippet}

<LoadedPanel
  {discussions}
  loadingText={canvasThreadCommandMessages.loadingThreads}
  notLoadedText={canvasThreadCommandMessages.threadsNotLoaded}
  {panel}
/>
