<!--
  What is open beside a pin of the editor's canvas (DS-12): a thread, or the list of those at one spot,
  over the canvas and in its pixels. The thread is the panel's thread view on the state that the Threads
  tab has too. Loaded when a pin is first opened or put.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";

  import GatheredThreads from "#lib/features/canvas-threads/gathered-threads.svelte";
  import {
    boxOfPin,
    hasRoomForThread,
    type Box,
    type CanvasThread,
    type Place,
  } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadBubble from "#lib/features/canvas-threads/thread-bubble.svelte";
  import { pinsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
  import {
    discussedObject,
    type DescribeObject,
    type FindObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import ThreadView from "#lib/features/discussions/thread-view.svelte";
  import { canvasRegionName, focusRegionItself } from "#lib/features/shell/region-cycle.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { objectBoxes } from "./discussed-boxes.ts";

  type Props = {
    discussions: EditorDiscussions;
    canvasView: CanvasLayerView;
  };

  let { discussions, canvasView }: Props = $props();

  const index = useDiagramIndex();
  const layout = useLayoutState();
  const { words } = canvasThreadMessages;

  const open = $derived(discussions.openCanvasThread);
  const thread = $derived(open.thread);
  const boxes = $derived(
    objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay),
  );
  const boxOf = (anchor: DiscussionAnchor): Box | null =>
    anchor.kind === "diagram" ? null : (boxes.get(anchor.id) ?? null);
  const findObject: FindObject = (kind, objectId) => discussions.findObject(kind, objectId);
  /** The pin that the bubble is beside, null while the canvas does not have it. */
  const pin = $derived(
    pinsOnCanvas(discussions.pinnedThreads, findObject, boxOf, discussions.pinMoves.seenSpots).find(
      ({ threads }) => threads.some(({ threadId }) => threadId === open.threadIds[0]),
    ) ?? null,
  );
  // The numbers can be from before the thread, and somebody else can delete it: the bubble stays then.
  $effect(() => {
    if (pin !== null) {
      open.lastSpot = { x: pin.x, y: pin.y };
    }
  });
  const spot = $derived<Place | null>(pin ?? open.lastSpot);
  const spotOnScreen = $derived(
    spot && {
      x: (spot.x - canvasView.viewRectangle.x) * canvasView.zoom,
      y: (spot.y - canvasView.viewRectangle.y) * canvasView.zoom,
    },
  );
  const canvasSize = $derived({
    width: canvasView.viewRectangle.width * canvasView.zoom,
    height: canvasView.viewRectangle.height * canvasView.zoom,
  });

  // A canvas that was just put on the page has no size yet.
  const isTooSmall = $derived(canvasSize.width > 0 && !hasRoomForThread(canvasSize));
  /** Without a spot, as on a group without tables, there is nothing to be beside. */
  const isWithoutPlace = $derived(spot === null && discussions.isIndexLoaded);
  $effect(() => {
    if (thread !== null && (isTooSmall || isWithoutPlace)) {
      open.moveToTab();
    }
  });

  const gatheredThreads = $derived(
    pin?.threads.filter(({ threadId }) => open.gatheredIds?.includes(threadId)) ?? [],
  );
  const threadLabel = $derived.by(() => {
    const known: CanvasThread | undefined = pin?.threads.find(
      ({ threadId }) => threadId === thread?.id,
    );
    const starter = known === undefined ? thread?.thread?.startedBy : known.startedBy;
    return canvasThreadMessages.threadBy(starter?.name ?? discussionMessages.deletedAccount);
  });
  /** Another one is measured and gets the focus anew. */
  const shownKey = $derived(open.gatheredIds === null ? (thread?.id ?? null) : "gathered");

  const describeObject: DescribeObject = (anchor, lastAnchorName) => {
    const described = discussedObject(anchor, findObject, lastAnchorName);
    return anchor.kind === "diagram" ? { ...described, name: words.wholeDiagram } : described;
  };
  const readOnlyReason = $derived(
    discussions.end === null ? words.viewOnly : words.ended[discussions.end],
  );

  /** The times in the bubble are told from here, to the minute. */
  let now = $state.raw(new Date());
  onMount(() => {
    const minuteTimer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(minuteTimer);
  });

  function readWhenVisible() {
    if (document.visibilityState === "visible" && discussions.end === null) {
      void thread?.load();
    }
  }

  // However it was closed, the focus goes back to its pin, or to the canvas when that is gone.
  $effect(() => {
    if (shownKey === null) {
      return;
    }
    const pinId = pin?.threads[0].threadId ?? null;
    const region = canvasView.container?.closest<HTMLElement>(
      `[data-editor-region=${canvasRegionName}]`,
    );
    const [shownThread, threadTool, closedThread] = [open, discussions.threadTool, thread];
    return () => {
      void tick().then(() => {
        const focused = document.activeElement;
        const isFocusFree = focused === null || focused === document.body || focused === region;
        if (shownThread.isOpen || threadTool.newPin !== null || !isFocusFree || !region) {
          return;
        }
        const pinButton =
          pinId === null || closedThread?.view.kind === "gone"
            ? null
            : region.querySelector<HTMLElement>(`[data-thread-pin="${CSS.escape(pinId)}"]`);
        if (pinButton !== null) {
          pinButton.focus({ preventScroll: true });
        } else if (region.isConnected) {
          focusRegionItself(region);
        }
      });
    };
  });

  /** After something in the bubble is gone that had the focus. */
  function focusBubble() {
    canvasView.container
      ?.closest(`[data-editor-region=${canvasRegionName}]`)
      ?.querySelector<HTMLElement>("[data-thread-bubble]")
      ?.focus({ preventScroll: true });
  }
</script>

<svelte:document onvisibilitychange={readWhenVisible} />

{#if spotOnScreen !== null && shownKey !== null && !(isTooSmall && thread !== null)}
  {#key shownKey}
    <ThreadBubble
      label={open.gatheredIds === null
        ? threadLabel
        : canvasThreadMessages.threadsHere(gatheredThreads.length)}
      pinBox={boxOfPin(spotOnScreen, 1)}
      {canvasSize}
      isHidden={discussions.pinMoves.draggedThreadId !== null || discussions.pinMoves.isConnecting}
      onClose={() => open.close()}
    >
      {#if open.gatheredIds !== null}
        <GatheredThreads
          threads={gatheredThreads}
          onOpen={(threadId) => void open.open(threadId)}
          onClose={() => open.close()}
        />
      {:else if thread !== null && discussions.opened}
        {@const { userId, copyLink } = discussions.opened}
        <ThreadView
          {thread}
          {words}
          frame="bubble"
          closeLabel={canvasThreadMessages.close}
          isPinned
          reader={{ userId, level: discussions.level }}
          {readOnlyReason}
          isMarkingRead={discussions.end === null}
          accessEndedReason={discussions.end === "access_ended" ? readOnlyReason : null}
          {describeObject}
          {now}
          onBack={() => open.close()}
          onShowOnCanvas={() => {}}
          onCopyLink={(threadId) => void copyLink(threadId)}
          onAttachElsewhere={() => discussions.pinMoves.startConnecting(thread)}
          onDetach={() => discussions.pinMoves.disconnect(thread.id)}
          isMenuWanted={open.isMenuWanted}
          onMenuShown={() => (open.isMenuWanted = false)}
          onFocusShown={focusBubble}
        />
      {/if}
    </ThreadBubble>
  {/key}
{/if}
