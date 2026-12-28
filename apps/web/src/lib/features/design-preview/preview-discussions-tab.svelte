<!-- The Discussions tab on the preview's diagram: `?show=view-only` and `?show=can-comment` give its level. -->
<script lang="ts">
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import { copyDiscussionLink } from "#lib/features/discussions/copy-discussion-link.ts";
  import DiscussionsPanel from "#lib/features/discussions/discussions-panel.svelte";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { selectedPreviewAnchor } from "./load-preview-discussions.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { nameInPreview, previewDiscussionsOf } from "./preview-discussions.ts";

  type Props = {
    diagramId: string;
    level: AccessLevel;
    now: Date;
    /** Whether the canvas has badges, which have more discussions. */
    hasBadges: boolean;
  };

  let { diagramId, level, now, hasBadges }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const place = useDiagramPlace();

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
    findObjectName={(kind, objectId) => nameInPreview(diagram, kind, objectId)}
    {now}
    unreadCount={summary.unreadCount}
    newThreadAnchor={() => selectedPreviewAnchor(editor)}
    onShowOnCanvas={showOnCanvas}
    onCopyLink={(threadId) =>
      void copyDiscussionLink(new URL(place.diagramPath(diagramId), location.origin), threadId)}
  />
{/await}
