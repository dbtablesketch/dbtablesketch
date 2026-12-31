<!-- The badges on the preview's canvas: of discussions (`?show=discussion-badges`, DS-03), with the numbers of
     its pretend server, and of the assistant's findings (`?show=assistant-findings`, AI-04.2). -->
<script lang="ts">
  import { untrack } from "svelte";

  import {
    groupNameBox,
    peopleNamesBox,
    type BadgeBox,
    type BadgeObstacle,
    type DiscussedBox,
  } from "#lib/features/discussions/badge-places.ts";
  import DiscussionBadgesLayer from "#lib/features/discussions/discussion-badges-layer.svelte";
  import type { DiscussionSummary } from "#lib/features/discussions/discussion-summary.svelte.ts";
  import type { AnchorNumbers } from "#lib/server-api/discussions-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewCanvasView } from "./preview-canvas-view.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { nameInPreview, previewDiscussionsOf } from "./preview-discussions.ts";

  type Props = {
    canvas: PreviewCanvasView;
    level: AccessLevel;
    hasDiscussions: boolean;
    /** The tables of the assistant's findings, with how many each has (AI-04.2). */
    findingCounts: ReadonlyMap<string, number>;
    onOpenFindings: (tableId: string) => void;
    /** The pins of threads, which no badge covers. */
    pinBoxes: readonly BadgeBox[];
  };

  let { canvas, level, hasDiscussions, findingCounts, onOpenFindings, pinBoxes }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  let summary = $state.raw<DiscussionSummary | null>(null);
  if (untrack(() => hasDiscussions)) {
    void previewDiscussionsOf(
      diagram,
      untrack(() => level),
      true,
    ).then((discussions) => (summary = discussions.summary));
  }

  const obstacles = $derived<BadgeObstacle[]>([
    ...canvas.tables.map(({ id, box }) => ({ objectId: id, ...box })),
    ...canvas.groups.map(({ id, name, box }) => ({ objectId: id, ...groupNameBox(box, name) })),
    ...diagram.notes.map(({ id, x, y, width, height }) => ({ objectId: id, x, y, width, height })),
    ...pinBoxes.map((box, position) => ({ objectId: `pin ${position}`, ...box })),
    // Not the object's own box, since its badge leaves them room too.
    ...canvas.placedSelections.map((selection) => ({
      objectId: `names at ${selection.objectId}`,
      ...peopleNamesBox(selection, canvas.zoom),
    })),
  ]);

  type Numbers = Pick<AnchorNumbers, "anchor" | "openCount" | "unreadCount">;

  function discussedBoxOf({ anchor, openCount, unreadCount }: Numbers): DiscussedBox[] {
    if (anchor.kind === "diagram") {
      return [];
    }
    const { kind, id: objectId } = anchor;
    const name = nameInPreview(diagram, kind, objectId);
    const table = kind === "table" ? canvas.tables.find(({ id }) => id === objectId) : undefined;
    const box =
      kind === "note"
        ? obstacles.find((obstacle) => obstacle.objectId === objectId)
        : (table ?? canvas.groups.find(({ id }) => id === objectId))?.box;
    if (name === null || box === undefined || table?.isCollapsed) {
      return [];
    }
    const { x, y, width, height } = box;
    // A selected group or note has its tools there.
    const hasToolsAbove =
      kind !== "table" && diagram.isSchemaEditable && editor.isSelected(kind, objectId);
    return [
      {
        objectId,
        kind,
        name,
        ...{ x, y, width, height },
        openCount,
        unreadCount,
        findingCount: findingCounts.get(objectId) ?? 0,
        isTopTaken: hasToolsAbove,
        isDimmed: table?.isDimmed ?? false,
      },
    ];
  }

  const onlyFindings = $derived.by(() => {
    const discussedIds = new Set(
      (summary?.anchors ?? []).flatMap(({ anchor }) =>
        anchor.kind === "diagram" ? [] : [anchor.id],
      ),
    );
    return [...findingCounts.keys()]
      .filter((id) => !discussedIds.has(id))
      .map((id): Numbers => ({ anchor: { kind: "table", id }, openCount: 0, unreadCount: 0 }));
  });

  /** None while presenting (DS-08.3), and none where tables are names alone (DS-03.3). */
  const discussedBoxes = $derived(
    canvas.areColumnNamesDrawn && editor.areDiscussionBadgesShown && !editor.isPresenting
      ? [...(summary?.anchors ?? []), ...onlyFindings].flatMap(discussedBoxOf)
      : [],
  );

  function openDiscussionsOf({ kind, objectId }: DiscussedBox) {
    editor.showRightPanelTab("discussions");
    void previewDiscussionsOf(diagram, level, true).then(({ discussions }) =>
      discussions.askForThreadsOf({ kind, id: objectId }),
    );
  }

  const objectStops = "[data-table-node], [data-note-node], [data-group-header]";
  const objectIdOfStop = (stop: HTMLElement) =>
    stop.dataset.tableNode ?? stop.dataset.noteNode ?? stop.dataset.groupHeader ?? null;

  function objectIdAt(element: Element): string | null {
    const stop = element.closest<HTMLElement>(objectStops);
    return stop === null ? null : objectIdOfStop(stop);
  }

  function stopOf(objectId: string): HTMLElement | null {
    const stops = [...document.querySelectorAll<HTMLElement>(objectStops)];
    return stops.find((stop) => objectIdOfStop(stop) === objectId) ?? null;
  }
</script>

<DiscussionBadgesLayer
  {discussedBoxes}
  {obstacles}
  view={canvas.viewRectangle}
  zoom={canvas.zoom}
  tabStops={{ tables: canvas.tableStops, objectIdAt, stopOf }}
  onOpen={openDiscussionsOf}
  {onOpenFindings}
  onFocusTable={canvas.focusTable}
  onShowCorner={({ x, y, width }) => canvas.centerOn(x + width, y)}
/>
