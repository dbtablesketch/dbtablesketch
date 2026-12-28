// The pointer and the keys while an object is chosen (DS-05.3), the same on both canvases. All of it is
// taken on the window, before a canvas or a list has it, so nothing is selected, moved, drawn or opened;
// panning, zooming and the controls of the canvas go on as they are.
import type { DiscussedObjectId } from "#lib/server-api/discussions-client.ts";

export type ChoosingPorts = {
  choose(object: DiscussedObjectId): void;
  cancel(): void;
  /** The table at a point where tables are drawn as rectangles, without elements of their own. */
  tableAtPoint?(clientX: number, clientY: number): string | null;
};

const canvasSelector = '[data-editor-region="canvas"]';
/** What is over the diagram and keeps its own clicks. */
const overCanvasSelector =
  "[data-canvas-control], [data-canvas-controls], [data-choosing-line], [role=toolbar], [role=dialog], [role=menu]";
const openLayerSelector = "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";
/** Parts of the canvas where a press would begin something else than a pan. */
const pressedPartSelector =
  ".svelte-flow__node, .svelte-flow__edge, [data-table-node], [data-note-node], [data-group-header], [data-relationship-hit], [data-relationship-grip], [data-note-resize], [data-discussion-badge]";
/** Inside a table, and yet nothing a discussion can be about. */
const noObjectSelector =
  "[data-column-row], [data-connection-handle], .svelte-flow__handle, [data-discussion-badge]";
const listSelector = "[data-list-table], [data-list-group]";

/** How long the rest of a double-click is kept from the canvas after its first click chose. */
const doubleClickMilliseconds = 500;

/** How far a press moves, in pixels, before it is a drag, whose click at the end chooses nothing. */
const dragPixels = 4;

function objectOfPart(part: HTMLElement | null): DiscussedObjectId | null {
  const { tableNode, noteNode, groupHeader } = part?.dataset ?? {};
  if (tableNode !== undefined) {
    return { kind: "table", id: tableNode };
  }
  if (noteNode !== undefined) {
    return { kind: "note", id: noteNode };
  }
  return groupHeader === undefined ? null : { kind: "group", id: groupHeader };
}

const partSelector = "[data-table-node], [data-note-node], [data-group-header]";

/** The object of the canvas under the pointer; null on a column, a line and the empty canvas. */
export function canvasObjectAt(element: Element): DiscussedObjectId | null {
  return element.closest(noObjectSelector) === null
    ? objectOfPart(element.closest<HTMLElement>(partSelector))
    : null;
}

/** The object whose focus stop this is: on the editor's canvas that is the node around a table. */
export function canvasObjectOfStop(element: Element): DiscussedObjectId | null {
  if (element.matches(partSelector)) {
    return objectOfPart(element as HTMLElement);
  }
  return element.matches(".svelte-flow__node")
    ? objectOfPart(element.querySelector<HTMLElement>("[data-table-node]"))
    : null;
}

/** The table or group whose name in the Tables list this is a part of. */
export function listedObjectAt(element: Element): DiscussedObjectId | null {
  const { listTable, listGroup } = element.closest<HTMLElement>(listSelector)?.dataset ?? {};
  if (listTable !== undefined) {
    return { kind: "table", id: listTable };
  }
  return listGroup === undefined ? null : { kind: "group", id: listGroup };
}

function swallow(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

const isOnDiagram = (element: Element): boolean =>
  element.closest(canvasSelector) !== null && element.closest(overCanvasSelector) === null;

const pressEvents = ["pointerdown", "mousedown", "touchstart"] as const;
const clickEvents = ["click", "dblclick", "contextmenu"] as const;

/** Ends what is left of the last choice, which would take the clicks of a new one. */
let stopLastChoice = () => {};

/** Takes the input until it is stopped. */
export function listenForChoice(ports: ChoosingPorts): () => void {
  stopLastChoice();
  let isChosen = false;
  /** Where the last press began, and whether it moved on from there. */
  let press: { x: number; y: number; isDrag: boolean } | null = null;

  function notePress({ clientX, clientY }: PointerEvent) {
    press = { x: clientX, y: clientY, isDrag: false };
  }

  /** On the way too, since a drag can end where it began. */
  function noteMove({ clientX, clientY }: PointerEvent) {
    if (press !== null && Math.hypot(clientX - press.x, clientY - press.y) > dragPixels) {
      press.isDrag = true;
    }
  }

  function handlePress(event: Event) {
    const { target } = event;
    if (!(target instanceof Element) || !isOnDiagram(target)) {
      return;
    }
    const isLasso = (event as MouseEvent).shiftKey;
    if (isChosen || isLasso || target.closest(pressedPartSelector) !== null) {
      // Not prevented, or a touch would bring no click.
      event.stopImmediatePropagation();
    }
  }

  function handleClick(event: Event) {
    const { target } = event;
    if (!(target instanceof Element)) {
      return;
    }
    const isInDiagram = isOnDiagram(target);
    const listed = isInDiagram ? null : listedObjectAt(target);
    if (!isInDiagram && listed === null) {
      return;
    }
    swallow(event);
    const { clientX, clientY, detail } = event as MouseEvent;
    // A key's click has no press before it, and its `detail` is 0.
    const endsDrag = detail > 0 && press?.isDrag === true;
    if (event.type !== "click" || isChosen || endsDrag) {
      return;
    }
    const object = listed ?? canvasObjectAt(target) ?? rectangleAt(target, clientX, clientY);
    if (object !== null) {
      isChosen = true;
      ports.choose(object);
    }
  }

  function rectangleAt(target: Element, x: number, y: number): DiscussedObjectId | null {
    if (target.closest(pressedPartSelector) !== null) {
      return null;
    }
    const tableId = ports.tableAtPoint?.(x, y) ?? null;
    return tableId === null ? null : { kind: "table", id: tableId };
  }

  function handleKey(event: KeyboardEvent) {
    const { target, key } = event;
    if (isChosen) {
      // The key that chose is still down, and the focus is elsewhere by now.
      if (event.repeat) {
        swallow(event);
      }
      return;
    }
    if (!(target instanceof Element) || event.isComposing) {
      return;
    }
    if (key === "Escape") {
      if (target.closest(openLayerSelector) === null) {
        swallow(event);
        ports.cancel();
      }
      return;
    }
    if ((key !== "Enter" && key !== " ") || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const object = canvasObjectOfStop(target);
    if (object !== null) {
      swallow(event);
      if (!event.repeat) {
        isChosen = true;
        ports.choose(object);
      }
    }
  }

  const options = { capture: true };
  window.addEventListener("pointerdown", notePress, options);
  window.addEventListener("pointermove", noteMove, options);
  for (const name of pressEvents) {
    window.addEventListener(name, handlePress, options);
  }
  for (const name of clickEvents) {
    window.addEventListener(name, handleClick, options);
  }
  window.addEventListener("keydown", handleKey, options);

  function removeListeners() {
    window.removeEventListener("pointerdown", notePress, options);
    window.removeEventListener("pointermove", noteMove, options);
    for (const name of pressEvents) {
      window.removeEventListener(name, handlePress, options);
    }
    for (const name of clickEvents) {
      window.removeEventListener(name, handleClick, options);
    }
    window.removeEventListener("keydown", handleKey, options);
  }

  return () => {
    if (isChosen) {
      stopLastChoice = removeListeners;
      setTimeout(removeListeners, doubleClickMilliseconds);
    } else {
      removeListeners();
    }
  };
}
