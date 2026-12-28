// Tab over the canvas with discussion badges (DS-03.2): a badge comes right after its object, wherever
// it is in the page, and every other step is the one there is without badges.
import {
  tableTabStep,
  type CanvasTableStops,
  type TableKeyStep,
} from "#lib/features/canvas-ui/canvas-table-keys.ts";
import { pageTabbables } from "#lib/features/shell/focus-outside-region.ts";

export type BadgeTabStep =
  | Extract<TableKeyStep, { kind: "focus-table" | "focus-element" }>
  | { kind: "focus-badge"; objectId: string };

/** How a canvas's objects are found in its page. */
export type BadgeTabStops = {
  tables: CanvasTableStops;
  /** The table, group or note whose focus stop is or holds `element`, or null. */
  objectIdAt(element: Element): string | null;
  /** The object's focus stop, null when it is not in the page. */
  stopOf(objectId: string): HTMLElement | null;
  /** Whether the object has a badge, in view or not. */
  hasBadge(objectId: string): boolean;
};

export const badgeAttribute = "data-discussion-badge";

function objectIdOfBadge(element: Element | undefined): string | null {
  return element?.getAttribute(badgeAttribute) ?? null;
}

/** Where a key press goes when a badge has a part in it, or null for what happens without badges. */
export function badgeTabStep(event: KeyboardEvent, stops: BadgeTabStops): BadgeTabStep | null {
  const { target } = event;
  if (
    event.key !== "Tab" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !(target instanceof HTMLElement) ||
    target.closest("[role=dialog], [role=alertdialog], [role=menu]") !== null
  ) {
    return null;
  }
  const direction = event.shiftKey ? -1 : 1;
  const everyStop = pageTabbables();
  const otherStops = everyStop.filter((element) => objectIdOfBadge(element) === null);

  const badgeObjectId = objectIdOfBadge(target);
  const objectId = badgeObjectId ?? stops.objectIdAt(target);
  const objectStop = objectId === null ? null : stops.stopOf(objectId);
  // An object can have stops of its own, as a table's comment icons.
  const lastOwnStop = objectStop
    ? otherStops.findLast((element) => objectStop.contains(element))
    : undefined;

  if (badgeObjectId !== null && direction === -1) {
    return lastOwnStop ? { kind: "focus-element", element: lastOwnStop } : null;
  }
  if (
    badgeObjectId === null &&
    direction === 1 &&
    objectId !== null &&
    target === lastOwnStop &&
    stops.hasBadge(objectId)
  ) {
    return { kind: "focus-badge", objectId };
  }

  const origin = badgeObjectId === null ? target : lastOwnStop;
  if (!origin) {
    return null;
  }
  const tableStep = tableTabStep(origin, direction, otherStops, stops.tables);
  const step =
    tableStep?.kind === "focus-table" || tableStep?.kind === "focus-element"
      ? tableStep
      : nextStop(otherStops, origin, direction);
  if (step === null) {
    return null;
  }
  if (direction === -1) {
    const reachedId = step.kind === "focus-table" ? step.tableId : stops.objectIdAt(step.element);
    if (reachedId !== null && reachedId !== objectId && stops.hasBadge(reachedId)) {
      return { kind: "focus-badge", objectId: reachedId };
    }
  }
  const nextInPage = everyStop[everyStop.indexOf(target) + direction];
  const isBadgeInTheWay = badgeObjectId !== null || objectIdOfBadge(nextInPage) !== null;
  return isBadgeInTheWay || tableStep !== null ? step : null;
}

function nextStop(
  tabbables: readonly HTMLElement[],
  origin: HTMLElement,
  direction: 1 | -1,
): Extract<BadgeTabStep, { kind: "focus-element" }> | null {
  const position = tabbables.indexOf(origin);
  const element = position === -1 ? undefined : tabbables[position + direction];
  return element ? { kind: "focus-element", element } : null;
}
