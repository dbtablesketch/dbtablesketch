<!--
  The pins of canvas threads over the canvas (DS-12.1), those in view, drawn in diagram units inside the
  zoomed layer of either canvas. The canvas says where its objects are.
-->
<script lang="ts">
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import type { DescribeObject } from "#lib/features/discussions/discussion-object.ts";
  import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

  import { pinsInView, type Box, type CanvasThread, type ShownPin } from "./pin-places.ts";
  import ThreadPin from "./thread-pin.svelte";

  type Props = {
    pins: readonly ShownPin[];
    /** What the canvas shows, in diagram units. */
    view: Box;
    zoom: number;
    /** The thread whose bubble is open, or those that are listed in it. */
    openThreadIds: readonly string[];
    /** The thread whose pin is held over an object, with that object's box. */
    connecting?: { threadId: string; box: Box } | null;
    describeObject: DescribeObject;
    colorNumberOf: (person: DiscussionParticipant | null) => number;
    /** The thread whose pin follows the pointer. */
    draggedThreadId?: string | null;
    /** Whether clicks go through the pins, to what is under them. */
    arePassedThrough?: boolean;
    onOpen: (pin: ShownPin) => void;
    /** A press on the pin of one thread, which can become a drag (DS-13.3). */
    onPress?: ((threadId: string, press: PointerEvent) => void) | undefined;
    onMenu?: ((pin: ShownPin) => void) | undefined;
  };

  let {
    pins,
    view,
    zoom,
    openThreadIds,
    connecting = null,
    describeObject,
    colorNumberOf,
    draggedThreadId = null,
    arePassedThrough = false,
    onOpen,
    onPress,
    onMenu,
  }: Props = $props();

  const shownPins = $derived(pinsInView(pins, view, zoom));

  function aboutOf({ anchor }: CanvasThread): string {
    const { about } = canvasThreadMessages;
    if (anchor.kind === "diagram" || anchor.kind === "note") {
      return about.free;
    }
    const { name, isOnCanvas } = describeObject(anchor);
    return isOnCanvas ? about[anchor.kind](name) : about.deleted(name);
  }

  const starterOf = ({ startedBy }: CanvasThread) =>
    startedBy?.name ?? discussionMessages.deletedAccount;

  function labelOf({ threads }: ShownPin): string {
    const [first, ...others] = threads;
    return others.length === 0
      ? canvasThreadMessages.pinLabel({
          starter: starterOf(first),
          about: aboutOf(first),
          answerCount: first.answerCount,
          isUnread: first.isUnread,
          isResolved: first.isResolved,
        })
      : canvasThreadMessages.gatheredLabel(
          threads.length,
          threads.filter(({ isResolved }) => !isResolved).length,
          threads.some(({ isUnread }) => isUnread),
        );
  }
</script>

{#if connecting !== null}
  <div
    aria-hidden="true"
    data-connecting-to
    class="pointer-events-none absolute z-20 rounded-lg border-dashed border-blueprint bg-blueprint/10"
    style="left: {connecting.box.x}px; top: {connecting.box.y}px; width: {connecting.box
      .width}px; height: {connecting.box.height}px; border-width: {2 / zoom}px;"
  ></div>
{/if}
{#each shownPins as pin (pin.threads[0].threadId)}
  {@const [thread] = pin.threads}
  {@const isSingle = pin.threads.length === 1}
  <ThreadPin
    pinId={thread.threadId}
    place={pin}
    {zoom}
    label={labelOf(pin)}
    person={isSingle
      ? {
          name: thread.startedBy?.name ?? "",
          colorNumber: colorNumberOf(thread.startedBy),
          photoAddress: thread.startedBy?.photoAddress ?? null,
        }
      : null}
    openCount={pin.threads.filter(({ isResolved }) => !isResolved).length}
    isUnread={pin.threads.some(({ isUnread }) => isUnread)}
    isResolved={pin.threads.every(({ isResolved }) => isResolved)}
    isOpen={pin.threads.some(({ threadId }) => openThreadIds.includes(threadId))}
    isConnecting={connecting !== null && connecting.threadId === thread.threadId}
    isDragged={draggedThreadId === thread.threadId}
    isPassedThrough={arePassedThrough}
    onOpen={() => onOpen(pin)}
    onPress={onPress && isSingle ? (press) => onPress(thread.threadId, press) : undefined}
    onMenu={onMenu && (() => onMenu(pin))}
  />
{/each}
