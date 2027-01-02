<!-- The Discussions tab of the editor's right panel (DS-02). -->
<script lang="ts">
  import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

  import type { EditorDiscussions } from "./editor-discussions.svelte.ts";
  import LoadedPanel from "./loaded-panel.svelte";
  import type { OpenedDiscussions } from "./open-discussions.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** How often the diagram was opened here: what is new meanwhile is read with it. */
    openCount: number;
    onShowOnCanvas: (anchor: DiscussionAnchor) => void;
    whenCanvasShown: (then: () => void) => void;
  };

  let { discussions, openCount, onShowOnCanvas, whenCanvasShown }: Props = $props();
</script>

{#snippet panel({ DiscussionsPanel, userId, copyLink, ...opened }: OpenedDiscussions, now: Date)}
  <DiscussionsPanel
    discussions={opened.discussions}
    reader={{ userId, level: discussions.level }}
    findObject={(kind, objectId) => discussions.findObject(kind, objectId)}
    {now}
    unreadCount={discussions.summary.unreadCount}
    {openCount}
    end={discussions.end}
    newThreadAnchor={() => discussions.selectedAnchor}
    {onShowOnCanvas}
    whenCanvasShown={(then) => {
      // One thing is chosen at a time.
      opened.canvasThreads.attachMode.cancel();
      whenCanvasShown(then);
    }}
    onCopyLink={(threadId) => void copyLink(threadId)}
  />
{/snippet}

<LoadedPanel
  {discussions}
  loadingText={discussionCommandMessages.loading}
  notLoadedText={discussionCommandMessages.notLoaded}
  {panel}
/>
