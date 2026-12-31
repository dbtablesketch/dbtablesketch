<!--
  Putting a canvas thread on the editor's canvas (DS-11): takes the input of the Thread tool and shows the
  new pin with the field beside it, over the canvas and in its pixels. The keyboard has a pin that the
  arrow keys move, which goes as soon as the pointer is used. Loaded when the tool is first chosen.
-->
<script lang="ts">
  import { tick, untrack } from "svelte";

  import NewCanvasThread from "#lib/features/canvas-threads/new-canvas-thread.svelte";
  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import {
    boxOfPin,
    newPinAt,
    newPinOnNote,
    newPinOnObject,
    spotOfPin,
    type NewPin,
    type Place,
  } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadBubble from "#lib/features/canvas-threads/thread-bubble.svelte";
  import ThreadPin from "#lib/features/canvas-threads/thread-pin.svelte";
  import { listenForThreadTool } from "#lib/features/canvas-threads/thread-tool-input.ts";
  import {
    discussedObject,
    objectGoneSentence,
    type DiscussedObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import { anchorNotFoundCode } from "#lib/features/discussions/discussion-problem.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import { canvasRegionName, focusRegionItself } from "#lib/features/shell/region-cycle.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionAnchor, StartedThread } from "#lib/server-api/discussions-client.ts";
  import { useAnnouncer } from "#lib/state/announcer.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { snapStep, useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { connectableObjects, objectBoxes } from "./discussed-boxes.ts";
  import { distanceIntoView } from "./focused-control-view.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** The colors of the people who are here, by their id. */
    colorsHere: ReadonlyMap<string, number>;
    canvasView: CanvasLayerView;
  };

  let { discussions, colorsHere, canvasView }: Props = $props();

  const announcer = useAnnouncer();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();

  /** Room around a pin that the keyboard moves, in pixels, as for the other controls of the canvas. */
  const marginAroundPin = 60;
  const { words, tool: toolWords } = canvasThreadMessages;

  const tool = $derived(discussions.threadTool);
  const boxes = $derived(
    objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay),
  );

  /** Where a pin is, null when its object is not there any more. */
  function spotOf({ anchor, pin }: NewPin): Place | null {
    if (anchor.kind === "diagram") {
      return pin;
    }
    const box = boxes.get(anchor.id);
    return box === undefined ? null : spotOfPin(pin, box);
  }

  const newSpot = $derived(tool.newPin && (spotOf(tool.newPin) ?? tool.lastSpot));
  $effect(() => {
    if (newSpot !== null) {
      tool.lastSpot = newSpot;
    }
  });
  const aimedSpot = $derived(tool.aimedPin && spotOf(tool.aimedPin));

  const canvasSize = $derived({
    width: canvasView.viewRectangle.width * canvasView.zoom,
    height: canvasView.viewRectangle.height * canvasView.zoom,
  });
  /** The spot on the screen, from the canvas's top left corner. */
  const onScreen = ({ x, y }: Place): Place => ({
    x: (x - canvasView.viewRectangle.x) * canvasView.zoom,
    y: (y - canvasView.viewRectangle.y) * canvasView.zoom,
  });

  const objects = () => connectableObjects(index, boxes, (id) => selection.isSelected(id));
  const noteBoxes = () =>
    [...boxes].flatMap(([id, box]) => (index.get(id)?.kind === "note" ? [box] : []));
  const pinAt = (spot: Place): NewPin => newPinAt(spot, objects(), noteBoxes());

  /** Where the keyboard begins: on the one selected object, else in the middle of the view (DS-11.5). */
  function firstPin(): NewPin {
    const [selectedId, ...otherIds] = selection.selectedIds;
    if (selectedId !== undefined && otherIds.length === 0) {
      const object = objects().find(({ id }) => id === selectedId);
      if (object !== undefined) {
        return newPinOnObject(object);
      }
      const box = boxes.get(selectedId);
      if (box !== undefined) {
        return newPinOnNote(box);
      }
    }
    return pinAt(viewport.viewCenter());
  }

  /** The pin that the keyboard has now, with its spot. */
  function currentAim(): { pin: NewPin; spot: Place } {
    const { aimedPin } = tool;
    if (aimedPin !== null && aimedSpot !== null) {
      return { pin: aimedPin, spot: aimedSpot };
    }
    const pin = firstPin();
    return { pin, spot: spotOf(pin) ?? viewport.viewCenter() };
  }

  function describe(anchor: DiscussionAnchor): DiscussedObject {
    const described = discussedObject(anchor, (kind, id) => discussions.findObject(kind, id));
    return anchor.kind === "diagram" ? { ...described, name: words.wholeDiagram } : described;
  }

  function placeInWords({ anchor }: NewPin): string {
    return anchor.kind === "table" || anchor.kind === "group"
      ? toolWords.on[anchor.kind](describe(anchor).name)
      : toolWords.on.free;
  }

  function bringIntoView(spot: Place) {
    const { x, y, width: w, height: h } = boxOfPin(spot, canvasView.zoom);
    const view = viewport.viewRect();
    const distance = distanceIntoView({ x, y, w, h }, view, marginAroundPin / canvasView.zoom);
    if (distance.x !== 0 || distance.y !== 0) {
      viewport.centerOn({ ...view, x: view.x + distance.x, y: view.y + distance.y });
    }
  }

  function focusField() {
    canvasView.container
      ?.querySelector<HTMLElement>("[data-thread-bubble] textarea")
      ?.focus({ preventScroll: true });
  }

  function putAt(clientX: number, clientY: number) {
    const corner = canvasView.container?.getBoundingClientRect();
    if (corner && !canvasView.isSpaceHeld) {
      const spot = {
        x: canvasView.viewRectangle.x + (clientX - corner.left) / canvasView.zoom,
        y: canvasView.viewRectangle.y + (clientY - corner.top) / canvasView.zoom,
      };
      tool.put(pinAt(spot), spot);
      if (tool.newPin !== null) {
        // The press took the focus off a field that stays.
        focusField();
      }
    }
  }

  function moveBy(steps: Place) {
    if (tool.newPin !== null) {
      return;
    }
    const { pin: before, spot } = currentAim();
    // At a low zoom a step on the grid would hardly be seen.
    const step = snapStep / Math.min(1, canvasView.zoom);
    const movedSpot = { x: spot.x + steps.x * step, y: spot.y + steps.y * step };
    const moved = pinAt(movedSpot);
    tool.aimedPin = moved;
    bringIntoView(movedSpot);
    if (placeInWords(moved) !== placeInWords(before)) {
      announcer.say(toolWords.moved(placeInWords(moved)));
    }
  }

  function putAimed() {
    if (tool.newPin !== null) {
      focusField();
      return;
    }
    const { pin, spot } = currentAim();
    if (tool.put(pin, spot)) {
      bringIntoView(spot);
    }
  }

  function leave() {
    if (tool.newPin === null) {
      tool.leave();
    } else {
      tool.close();
    }
  }

  $effect(() => {
    if (!tool.isChosen) {
      return;
    }
    return untrack(() => {
      const startedTool = tool;
      if (startedTool.newPin === null) {
        startedTool.aimedPin = firstPin();
        announcer.say(toolWords.chosen(placeInWords(startedTool.aimedPin)));
      }
      const stopListening = listenForThreadTool({
        putAt,
        pointerMoved: () => (startedTool.aimedPin = null),
        moveBy,
        putAimed,
        leave,
      });
      return () => {
        stopListening();
        startedTool.aimedPin = null;
      };
    });
  });

  /** The focus was in the field. Unless it went elsewhere it is on the canvas afterwards. */
  function returnFocus(region: HTMLElement | null | undefined) {
    const focused = document.activeElement;
    if (region?.isConnected && (focused === null || focused === document.body)) {
      focusRegionItself(region);
    }
  }

  $effect(() => {
    if (tool.newPin === null) {
      return;
    }
    const region = canvasView.container?.closest<HTMLElement>(
      `[data-editor-region=${canvasRegionName}]`,
    );
    const usedTool = tool;
    return () => {
      void tick().then(() => {
        if (usedTool.newPin === null) {
          returnFocus(region);
        }
      });
    };
  });

  async function finish(sending: Promise<StartedThread | null>) {
    const { container } = canvasView;
    const started = await sending;
    if (started === null) {
      return;
    }
    announcer.say(toolWords.sent);
    await tick();
    const focused = document.activeElement;
    if (focused === document.body || focused?.matches("[data-editor-region]")) {
      container
        ?.querySelector<HTMLElement>(`[data-thread-pin="${CSS.escape(started.thread.id)}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  /** The free pin in place of an object that the server does not have (DS-05.5). */
  const offer = $derived.by(() => {
    const anchor = tool.newPin?.anchor;
    return tool.draft?.problem?.code !== anchorNotFoundCode ||
      anchor === undefined ||
      anchor.kind === "diagram"
      ? null
      : {
          sentence: objectGoneSentence(anchor, (kind, id) => discussions.findObject(kind, id)),
          label: discussionMessages.objectGone.discussDiagram,
          onAccept: () => void finish(tool.sendFromFreePin()),
        };
  });
  const readOnlyReason = $derived.by(() => {
    if (tool.canPlace) {
      return null;
    }
    return discussions.end === null ? words.viewOnly : words.ended[discussions.end];
  });
</script>

{#snippet ownPin(spot: Place, isOpen: boolean)}
  {#if discussions.opened}
    {@const { userId, userName } = discussions.opened}
    <ThreadPin
      pinId="new"
      place={onScreen(spot)}
      zoom={1}
      label=""
      person={{ name: userName, colorNumber: pinColorNumber(userId, colorsHere) }}
      openCount={0}
      isUnread={false}
      isResolved={false}
      {isOpen}
      onOpen={() => {}}
    />
  {/if}
{/snippet}

{#if tool.newPin !== null && newSpot !== null && tool.draft !== null}
  <!-- It is no button before there is a thread to open. -->
  <div class="pointer-events-none absolute inset-0 overflow-hidden" inert data-new-thread-pin>
    {@render ownPin(newSpot, true)}
  </div>
  <!-- The wheel scrolls in the bubble and does not move the canvas. -->
  <div class="nowheel contents">
    <ThreadBubble
      label={canvasThreadMessages.newThread}
      pinBox={boxOfPin(onScreen(newSpot), 1)}
      {canvasSize}
      onClose={() => tool.close()}
    >
      <NewCanvasThread
        draft={tool.draft}
        discussedObject={describe(tool.newPin.anchor)}
        {offer}
        {readOnlyReason}
        onSend={() => void finish(tool.send())}
        onClose={() => tool.close()}
      />
    </ThreadBubble>
  </div>
{:else if aimedSpot !== null}
  <div class="pointer-events-none absolute inset-0 overflow-hidden" inert data-aimed-thread-pin>
    {@render ownPin(aimedSpot, false)}
  </div>
{/if}
