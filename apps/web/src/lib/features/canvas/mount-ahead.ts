// Which tables and lines are on the page while the view moves (PF-01.5, #1485). Tables stand in rows and
// columns, so with only those in view on the page a whole column comes in with one step of a pan, and
// that one frame draws it all. Here those that the view nears are put on the page a few with each step, and
// those it left are taken off the same way. What is in view is always there, and a view that jumps or zooms
// has on the page what is in view and nothing else.
// Svelte Flow asks through `onlyRenderVisibleElements` (patches/@xyflow%2Fsvelte), for its nodes and edges.

/** The view as Svelte Flow has it: where the diagram's origin is on the screen, the zoom and the size. */
export type MovingView = { x: number; y: number; zoom: number; width: number; height: number };

/** How many screen pixels beyond each side of the view count as near. */
export type Reach = { left: number; right: number; top: number; bottom: number };

/** An element that waits or was left: whether it is in view, or beside which side and how many pixels off. */
export type ElementBesideView = {
  id: string;
  isInView: boolean;
  side: keyof Reach;
  distance: number;
};

/** Which of those that wait come on the page with this step, and which of those the view left go. */
export type ChooseMounts = (
  waiting: readonly ElementBesideView[],
  left: readonly ElementBesideView[],
) => { added: ReadonlySet<string>; removed: ReadonlySet<string> };

/** How far ahead of a moving view elements are put on the page, in screen pixels. */
export const reachPixels = 112;
/** And on its other sides, so that a turn does not bring back at once what just left. */
export const marginPixels = 48;
/** What was left is on the page no further from the view than this. */
export const farPixels = 160;
/** An axis has come to rest after this many steps that took it no further. */
const restSteps = 12;
/** A hand trembles: the view has turned once it went back this many screen pixels. */
export const turnPixels = 16;
/** From rest the first few pixels say where it goes, so that little of the first column comes at once. */
const startPixels = 3;
/** A step of more than this share of the view is a jump. */
const mostMovedShare = 0.25;

/** Follows one axis: which side the view moves to, in screen pixels added up. */
class Heading {
  side: -1 | 0 | 1 = 0;
  #position = 0;
  #furthest = 0;
  #stepsAtRest = 0;

  move(pixels: number): void {
    this.#position += pixels;
    this.#stepsAtRest += 1;
    const fromFurthest = this.#position - this.#furthest;
    if (fromFurthest * this.side > 0) {
      this.#furthest = this.#position;
      this.#stepsAtRest = 0;
    } else if (Math.abs(fromFurthest) >= (this.side === 0 ? startPixels : turnPixels)) {
      this.side = fromFurthest > 0 ? 1 : -1;
      this.#furthest = this.#position;
      this.#stepsAtRest = 0;
    } else if (this.#stepsAtRest >= restSteps) {
      this.side = 0;
      this.#furthest = this.#position;
    }
  }
}

/** How many elements a step puts on the page at most: one at 100%, more of the smaller ones further out. */
const mostPerStep = (zoom: number) => Math.max(1, Math.round(1.2 / zoom));

/**
 * All that is in view, then up to the count of a step those on the sides the view moves to and the others,
 * the nearest first. More of them when they would be late otherwise. What was left goes by that count too,
 * but all that is far off at once: a quick pan leaves more than the steps could take away.
 */
const chooseUpTo =
  (
    mostAtRest: number,
    isAhead: Readonly<Record<keyof Reach, boolean>>,
    pixelsPerStep: Readonly<Reach>,
  ): ChooseMounts =>
  (waiting, left) => {
    const inView = waiting.filter((element) => element.isInView);
    const sorted = waiting
      .filter((element) => !element.isInView)
      .toSorted(
        (one, other) =>
          Number(isAhead[other.side]) - Number(isAhead[one.side]) || one.distance - other.distance,
      );
    // Large steps, as of a slow computer, leave few of them until a column is in view: so many more each.
    const most = sorted.reduce((count, { side, distance }, position) => {
      const stepsLeft = Math.max(1, Math.floor(distance / Math.max(1, pixelsPerStep[side])));
      return isAhead[side] ? Math.max(count, Math.ceil((position + 1) / stepsLeft)) : count;
    }, mostAtRest);
    const ahead = sorted.slice(0, Math.max(0, most - inView.length));
    const farOff = left.filter(({ distance }) => distance > farPixels);
    const closeBy = left.filter(({ distance }) => distance <= farPixels);
    return {
      added: new Set([...inView, ...ahead].map(({ id }) => id)),
      removed: new Set([...farOff, ...closeBy.slice(0, most)].map(({ id }) => id)),
    };
  };

/** One canvas's view as it moves. */
export class MountAhead {
  #last: MovingView | null = null;
  #horizontal = new Heading();
  #vertical = new Heading();
  #hasMoved = false;

  /** What is near now and how to choose from it, or null for exactly what is in view. */
  begin(view: MovingView): { reach: Reach; choose: ChooseMounts } | null {
    const last = this.#last;
    this.#last = view;
    if (last === null || !this.#isPan(last, view)) {
      this.#horizontal = new Heading();
      this.#vertical = new Heading();
      this.#hasMoved = false;
      return null;
    }
    const movedRight = last.x - view.x;
    const movedDown = last.y - view.y;
    this.#horizontal.move(movedRight);
    this.#vertical.move(movedDown);
    const horizontal = this.#horizontal.side;
    const vertical = this.#vertical.side;
    this.#hasMoved ||= horizontal !== 0 || vertical !== 0;
    if (!this.#hasMoved) {
      return null;
    }
    const isAhead = {
      left: horizontal < 0,
      right: horizontal > 0,
      top: vertical < 0,
      bottom: vertical > 0,
    };
    const reachOf = (side: keyof Reach) => (isAhead[side] ? reachPixels : marginPixels);
    return {
      reach: {
        left: reachOf("left"),
        right: reachOf("right"),
        top: reachOf("top"),
        bottom: reachOf("bottom"),
      },
      choose: chooseUpTo(mostPerStep(view.zoom), isAhead, {
        left: Math.abs(movedRight),
        right: Math.abs(movedRight),
        top: Math.abs(movedDown),
        bottom: Math.abs(movedDown),
      }),
    };
  }

  #isPan(last: MovingView, view: MovingView): boolean {
    return (
      last.width === view.width &&
      last.height === view.height &&
      // Each change of the zoom styles all that is on the page again, so nothing more is on it then.
      last.zoom === view.zoom &&
      Math.abs(view.x - last.x) <= view.width * mostMovedShare &&
      Math.abs(view.y - last.y) <= view.height * mostMovedShare
    );
  }
}
