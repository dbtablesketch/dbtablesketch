<!-- The Discussions tab on the preview's diagram: `?show=view-only` and `?show=can-comment` give its level. -->
<script lang="ts">
  import { onMount } from "svelte";

  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import type { AttachMode } from "#lib/features/discussions/attach-mode.svelte.ts";
  import { copyDiscussionLink } from "#lib/features/discussions/copy-discussion-link.ts";
  import DiscussionsPanel from "#lib/features/discussions/discussions-panel.svelte";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { selectedPreviewAnchor } from "./load-preview-discussions.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { startOthersWriting } from "./preview-others-writing.ts";
  import { findInPreview, previewDiscussionsOf } from "./preview-discussions.ts";

  type Props = {
    diagramId: string;
    level: AccessLevel;
    now: Date;
    /** Whether the canvas has badges, which have more discussions. */
    hasBadges: boolean;
    /** Whether others answer and delete the open discussion meanwhile (RT-03.4). */
    areOthersWriting: boolean;
    /** An object is to be chosen on the canvas for the open discussion (DS-05.3). */
    onStartChoosing: (attachMode: AttachMode) => void;
  };

  let { diagramId, level, now, hasBadges, areOthersWriting, onStartChoosing }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const place = useDiagramPlace();

  onMount(() =>
    areOthersWriting
      ? startOthersWriting(previewDiscussionsOf(diagram, level, hasBadges))
      : undefined,
  );

  function showOnCanvas(anchor: DiscussionAnchor) {
    void withCanvasShown(editor, () => {
      if (anchor.kind === "table") {
        editor.locateTable(anchor.id);
      } else if (anchor.kind === "group") {
        editor.locateGroup(anchor.id);
      } else if (anchor.kind === "note") {
        editor.select({ kind: "note", id: anchor.id });
        editor.zoomToSelection();
      }
    });
  }
</script>

{#await previewDiscussionsOf(diagram, level, hasBadges) then { discussions, reader, summary }}
  <DiscussionsPanel
    {discussions}
    {reader}
    findObject={(kind, objectId) => findInPreview(diagram, kind, objectId)}
    {now}
    unreadCount={summary.unreadCount}
    newThreadAnchor={() => selectedPreviewAnchor(editor)}
    onShowOnCanvas={showOnCanvas}
    whenCanvasShown={(then) =>
      void withCanvasShown(editor, () => {
        then();
        onStartChoosing(discussions.attachMode);
      })}
    onCopyLink={(threadId) =>
      void copyDiscussionLink(new URL(place.diagramPath(diagramId), location.origin), threadId)}
  />
{/await}
