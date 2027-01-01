// Finds the control a step points at, by its `data-tour-stop`.
import { isInside, type Box } from "./tour-bubble-place.ts";
import type { TourStep, TourStop } from "./tour-steps.ts";

function boxOf(element: Element): Box {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

/** The box of a control on the page. A straight line has no width or no height. */
function shownBoxOf(element: Element): Box | null {
  const box = boxOf(element);
  return box.width > 0 || box.height > 0 ? box : null;
}

/** Whether the whole control is in the free area, and in the canvas where it is on it. */
function isInView(element: Element, box: Box, free: Box): boolean {
  const surrounding = element.parentElement?.closest("[data-tour-stop]");
  return isInside(box, free) && (!surrounding || isInside(box, boxOf(surrounding)));
}

/**
 * The step's control and its box: the one already pointed at while it is in view, else the first that
 * is, as there are many lines on a canvas, else the first on the page.
 */
export function findTourStop(
  step: Pick<TourStep, "stop" | "narrowStop">,
  free: Box,
  current: Element | null,
): { element: Element; box: Box } | null {
  const stopNames = [step.stop, step.narrowStop].filter((stop): stop is TourStop => Boolean(stop));
  for (const stopName of stopNames) {
    const selector = `[data-tour-stop="${stopName}"]`;
    if (current?.isConnected && current.matches(selector)) {
      const box = shownBoxOf(current);
      if (box && isInView(current, box, free)) {
        return { element: current, box };
      }
    }
    let firstShown: { element: Element; box: Box } | null = null;
    for (const element of document.querySelectorAll(selector)) {
      const box = shownBoxOf(element);
      if (!box) {
        continue;
      }
      if (isInView(element, box, free)) {
        return { element, box };
      }
      firstShown ??= { element, box };
    }
    if (firstShown) {
      return firstShown;
    }
  }
  return null;
}
