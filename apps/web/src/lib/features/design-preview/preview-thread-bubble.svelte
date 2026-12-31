<!--
  What is open beside a pin on the preview's canvas: a thread, the field for a new one with its pin, or
  the threads at one spot. In pixels of the canvas.
-->
<script lang="ts">
  import { onDestroy, tick } from "svelte";

  import GatheredThreads from "#lib/features/canvas-threads/gathered-threads.svelte";
  import NewCanvasThread from "#lib/features/canvas-threads/new-canvas-thread.svelte";
  import {
    boxOfPin,
    hasRoomForThread,
    spotOfPin,
    type Place,
  } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadBubble from "#lib/features/canvas-threads/thread-bubble.svelte";
  import ThreadPin from "#lib/features/canvas-threads/thread-pin.svelte";
  import ThreadView from "#lib/features/discussions/thread-view.svelte";
  import { focusRegionItself } from "#lib/features/shell/region-cycle.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { boxOnCanvas, type PreviewCanvasThreads } from "./preview-canvas-threads.svelte.ts";
  import type { PreviewCanvasView } from "./preview-canvas-view.ts";

  type Props = {
    canvas: PreviewCanvasView;
    threads: PreviewCanvasThreads;
    now: Date;
    onCopyLink: (threadId: string) => void;
  };

  let { canvas, threads, now, onCopyLink }: Props = $props();

  const editor = useEditorPreviewState();

  const canvasSize = $derived({
    width: canvas.viewRectangle.width * canvas.zoom,
    height: canvas.viewRectangle.height * canvas.zoom,
  });
  const hasRoom = $derived(hasRoomForThread(canvasSize));
  const openThread = $derived(threads.state.threadBesidePin);

  /** As on a group whose tables are gone; a thread that was just stored is not known yet. */
  const isWithoutPlace = $derived(
    openThread !== null &&
      threads.threads.some(({ id }) => id === openThread.id) &&
      threads.spotOn(canvas, openThread.id) === null,
  );

  // On a canvas too narrow or too low for it, or without a place, it is in the Threads tab (DS-12.3).
  $effect(() => {
    if (openThread !== null && (!hasRoom || isWithoutPlace)) {
      const { id } = openThread;
      threads.state.askForThread(id);
      threads.close();
      editor.showRightPanelTab("threads");
    }
  });

  const newSpot = $derived(
    threads.newPin === null
      ? null
      : spotOfPin(threads.newPin.pin, boxOnCanvas(canvas, threads.newPin.anchor)),
  );
  const openSpot = $derived.by((): Place | null => {
    const openId = threads.gatheredIds?.[0] ?? openThread?.id;
    return (
      newSpot ??
      threads
        .pinsOn(canvas)
        .find((pin) => pin.threads.some(({ threadId }) => threadId === openId)) ??
      null
    );
  });
  /** The spot on the screen, from the canvas's top left corner. */
  const onScreen = ({ x, y }: Place): Place => ({
    x: (x - canvas.viewRectangle.x) * canvas.zoom,
    y: (y - canvas.viewRectangle.y) * canvas.zoom,
  });
  const gatheredThreads = $derived(
    threads.threadsOn(canvas).filter(({ threadId }) => threads.gatheredIds?.includes(threadId)),
  );

  /** Another one is measured and gets the focus anew. */
  const shown = $derived(
    threads.newPin !== null
      ? { key: "new", label: canvasThreadMessages.newThread }
      : threads.gatheredIds !== null
        ? { key: "gathered", label: canvasThreadMessages.threadsHere(gatheredThreads.length) }
        : openThread !== null && hasRoom
          ? { key: openThread.id, label: threadLabel(openThread.id) }
          : null,
  );

  function threadLabel(threadId: string): string {
    const starter = threads.threads.find(({ id }) => id === threadId)?.startedBy;
    return canvasThreadMessages.threadBy(starter?.name ?? "");
  }

  const findPin = (threadId: string | null) =>
    document.querySelector<HTMLElement>(`[data-thread-pin="${CSS.escape(threadId ?? "")}"]`);

  /** The pin that had the bubble, null for a new thread's. */
  let pinWithBubble: string | null = null;
  // However it was closed, the focus goes back to the pin, or to the canvas when that is gone.
  $effect(() => {
    if (shown !== null) {
      const openId = threads.gatheredIds?.[0] ?? openThread?.id;
      const openPin = threads
        .pinsOn(canvas)
        .find((pin) => pin.threads.some(({ threadId }) => threadId === openId));
      pinWithBubble = openPin?.threads[0].threadId ?? null;
      return () => {
        void tick().then(() => {
          const focused = document.activeElement;
          const region = document.querySelector<HTMLElement>("[data-editor-region=canvas]");
          const hasFocusElsewhere =
            focused !== null && focused !== document.body && focused !== region;
          if (!threads.isBubbleOpen && !hasFocusElsewhere) {
            const pin = findPin(pinWithBubble);
            if (pin !== null) {
              pin.focus({ preventScroll: true });
            } else if (region !== null) {
              focusRegionItself(region);
            }
          }
        });
      };
    }
  });

  async function send() {
    if (await threads.send()) {
      editor.tool = "select";
    }
  }

  /** After something in the bubble is gone that had the focus. */
  function focusBubble() {
    document.querySelector<HTMLElement>("[data-thread-bubble]")?.focus({ preventScroll: true });
  }

  onDestroy(() => threads.close());
</script>

{#if !editor.isPresenting && openSpot !== null}
  {#if threads.newPin !== null}
    {@const spot = onScreen(openSpot)}
    <!-- It is no button before there is a thread to open. -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden" inert data-new-thread-pin>
      <ThreadPin
        pinId="new"
        place={spot}
        zoom={1}
        label=""
        person={{
          name: threads.viewer.name,
          colorNumber: threads.colorNumberOf(threads.viewer),
        }}
        openCount={0}
        isUnread={false}
        isResolved={false}
        isOpen
        onOpen={() => {}}
      />
    </div>
  {/if}
  {#if shown !== null}
    {#key shown.key}
      <ThreadBubble
        label={shown.label}
        pinBox={boxOfPin(onScreen(openSpot), 1)}
        {canvasSize}
        isHidden={threads.pinMoves.draggedThreadId !== null || threads.pinMoves.isConnecting}
        onClose={() => threads.close()}
      >
        {#if threads.newPin !== null}
          <NewCanvasThread
            draft={threads.state.drafts.newCanvasThread}
            discussedObject={threads.describeObject(threads.newPin.anchor)}
            onSend={() => void send()}
            onClose={() => threads.close()}
          />
        {:else if threads.gatheredIds !== null}
          <GatheredThreads
            threads={gatheredThreads}
            onOpen={(threadId) => threads.open(threadId)}
            onClose={() => threads.close()}
          />
        {:else if openThread !== null}
          <ThreadView
            thread={openThread}
            words={canvasThreadMessages.words}
            frame="bubble"
            closeLabel={canvasThreadMessages.close}
            isPinned
            reader={threads.reader}
            readOnlyReason={canvasThreadMessages.words.viewOnly}
            isMarkingRead
            accessEndedReason={null}
            describeObject={threads.describeObject}
            {now}
            onBack={() => threads.close()}
            onShowOnCanvas={() => {}}
            {onCopyLink}
            onAttachElsewhere={() => threads.pinMoves.startConnecting(openThread)}
            onDetach={() => threads.pinMoves.disconnect(openThread.id)}
            isMenuWanted={threads.isMenuWanted}
            onMenuShown={() => (threads.isMenuWanted = false)}
            onFocusShown={focusBubble}
          />
        {/if}
      </ThreadBubble>
    {/key}
  {/if}
{/if}
