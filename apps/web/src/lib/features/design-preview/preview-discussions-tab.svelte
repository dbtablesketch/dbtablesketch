<!-- The Discussions tab on the preview's diagram: `?show=view-only` and `?show=can-comment` give its level. -->
<script lang="ts">
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import DiscussionsPanel from "#lib/features/discussions/discussions-panel.svelte";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import {
    copyDiscussionLink,
    nameInPreview,
    previewDiscussionsOf,
  } from "./preview-discussions.ts";

  let { diagramId, level, now }: { diagramId: string; level: AccessLevel; now: Date } = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const place = useDiagramPlace();

  /** The one selected table, group or note, else the diagram. */
  function selectedAnchor(): DiscussionAnchor {
    const { selection } = editor;
    return selection === null || selection.kind === "relationship"
      ? { kind: "diagram" }
      : { kind: selection.kind, id: selection.id };
  }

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

{#await previewDiscussionsOf(diagram, level) then { discussions, reader }}
  <DiscussionsPanel
    {discussions}
    {reader}
    findObjectName={(kind, objectId) => nameInPreview(diagram, kind, objectId)}
    {now}
    newThreadAnchor={selectedAnchor}
    onShowOnCanvas={showOnCanvas}
    onCopyLink={(threadId) =>
      void copyDiscussionLink(new URL(place.diagramPath(diagramId), location.origin), threadId)}
  />
{/await}
