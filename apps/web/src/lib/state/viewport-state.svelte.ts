// ViewportState (11-ui-architecture.md, State): where the canvas looks (x, y, zoom) and how big
// it is, saved per diagram in browser storage. The canvas owns the real viewport (Svelte Flow);
// it reports every move here and attaches a driver, so commands (zoom keys, fit to view, locate)
// can move the view without knowing Svelte Flow.
import type { Rect } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { browserRememberedValues, type RememberedValues } from "#lib/storage/remembered-values.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export type Viewport = { x: number; y: number; zoom: number };

export type ViewportDriver = {
  /** Moves the view, gliding over `duration` milliseconds (0 moves at once). */
  setViewport(viewport: Viewport, duration: number): void;
  /** Whether the whole diagram has too many tables to glide past whole screens of them. */
  isLargeDiagram(): boolean;
};

/** Pinch and wheel zoom anywhere between these (CV-01.2). */
export const minimumZoom = 0.1;
export const maximumZoom = 2;
/** Zoom steps for the buttons and the `=` and `-` keys (CV-17.2). */
export const zoomSteps = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
/**
 * Space fit to view leaves around the diagram, in screen pixels, as in the design preview: 40 on
 * each side across and 64 above and below (CV-17.1).
 */
const fitMarginAcross = 40;
const fitMarginDown = 64;
/**
 * Fit to view puts the diagram this many diagram units above the middle of the view, as the
 * design preview does (CV-17.1).
 */
const fitCentreLift = 24;
/**
 * Fit to view (and zoom to selection) never zooms out below this, as in the design preview, so
 * names stay readable; a larger diagram is centred and the rest is a pan away (CV-17.1).
 */
export const lowestFitZoom = 0.45;
const glideMilliseconds = 180;
/**
 * In a large diagram a box further away than this many screens is gone to at once: a glide would
 * pass whole screens of tables in each frame, all drawn for nothing (CM-03.6).
 */
const longestGlideInScreens = 2;
const contextKey = Symbol("viewport-state");

function storageKey(diagramId: string): string {
  return storageName(`dbtablesketch.viewport.${diagramId}`);
}

export function clampZoom(zoom: number): number {
  return Math.min(maximumZoom, Math.max(minimumZoom, zoom));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export class ViewportState {
  x = $state(0);
  y = $state(0);
  zoom = $state(1);
  /** The canvas size in screen pixels. */
  width = $state(0);
  height = $state(0);
  readonly #diagramId: string | null;
  readonly #startView: Viewport | null;
  readonly #rememberedValues: RememberedValues | null;
  /**
   * Whether opening shows the whole diagram however small it gets, as a template's does the first
   * time (TP-01.2); any other diagram opens at `lowestFitZoom` at least (CV-17.1).
   */
  opensWhole = false;
  #driver: ViewportDriver | null = null;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Where a glide is heading, so a key pressed during it steps on from there. */
  #glideTarget: Viewport | null = null;
  #glideTimer: ReturnType<typeof setTimeout> | null = null;
  /** Ends following a person (RT-08); null while nobody is followed. */
  #endFollowing: (() => void) | null = null;
  /**
   * Whether the canvas is where following brought it, which is never saved (RT-08.7). It stays so after
   * following has ended, until the person moves the canvas themselves.
   */
  #isBroughtByFollowing = false;

  /**
   * Without a diagram id the view is not saved: every opening starts at `startView`, or fits the
   * diagram (VH-03.2).
   */
  constructor(
    diagramId: string | null,
    startView: Viewport | null = null,
    rememberedValues: RememberedValues | null = browserRememberedValues(),
  ) {
    this.#diagramId = diagramId;
    this.#startView = startView;
    this.#rememberedValues = rememberedValues;
  }

  /** Without a driver (the canvas left the page) the view is saved at once, so it comes back. */
  attach(driver: ViewportDriver | null): void {
    this.#driver = driver;
    if (driver === null && this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#save();
    }
  }

  /**
   * The viewport saved for this diagram, or null the first time it is opened. While a person is followed
   * it is where the canvas is, so a canvas that comes back does not go to this person's own view.
   */
  restore(): Viewport | null {
    if (this.isFollowing) {
      return this.#targetView();
    }
    if (this.#diagramId === null) {
      return this.#startView;
    }
    try {
      const saved = JSON.parse(
        this.#rememberedValues?.getItem(storageKey(this.#diagramId)) ?? "null",
      ) as Viewport | null;
      if (saved && [saved.x, saved.y, saved.zoom].every(Number.isFinite)) {
        return { x: saved.x, y: saved.y, zoom: clampZoom(saved.zoom) };
      }
    } catch {
      // Blocked or broken storage: start with fit to view.
    }
    return null;
  }

  /** The canvas reports where it looks; the viewport is saved shortly after it stops moving. */
  update(viewport: Viewport): void {
    this.x = viewport.x;
    this.y = viewport.y;
    this.zoom = viewport.zoom;
    if (this.#diagramId === null || this.#isBroughtByFollowing) {
      return;
    }
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
    }
    this.#saveTimer = setTimeout(() => this.#save(), 300);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Whether the canvas stays with somebody else's view (RT-08). */
  get isFollowing(): boolean {
    return this.#endFollowing !== null;
  }

  /** From now on `followArea` moves the canvas, until `stopFollowing` or a move of the person's own. */
  startFollowing(onEndedByPerson: () => void): void {
    if (!this.#isBroughtByFollowing) {
      if (this.#saveTimer || this.#glideTarget) {
        clearTimeout(this.#saveTimer ?? undefined);
        this.#save(this.#targetView());
      }
      this.#isBroughtByFollowing = true;
    }
    this.#endFollowing = onEndedByPerson;
  }

  stopFollowing(): void {
    this.#endFollowing = null;
  }

  /** The person ends following without a move, with Escape. Tells whether they followed anybody. */
  endFollowing(): boolean {
    const end = this.#endFollowing;
    this.#endFollowing = null;
    end?.();
    return end !== null;
  }

  /**
   * The person pans or zooms by themselves, which ends following (RT-08.3). The canvas says so for the
   * wheel and drags; the methods here say it for the keys, the buttons, the minimap and locate.
   */
  noteOwnMove(): void {
    this.#isBroughtByFollowing = false;
    this.endFollowing();
  }

  /** Where the canvas is, or where a running glide ends. */
  #targetView(): Viewport {
    const { x, y, zoom } = this.#glideTarget ?? this;
    return { x, y, zoom };
  }

  /** The diagram rectangle on screen, or the one a running glide ends on. */
  viewRect(): Rect {
    const { x, y, zoom } = this.#targetView();
    return { x: -x / zoom, y: -y / zoom, w: this.width / zoom, h: this.height / zoom };
  }

  /** Where the view is, or where a running glide ends, to go back to with `showView`. */
  viewToKeep(): Viewport {
    const { x, y, zoom } = this.#targetView();
    return { x, y, zoom };
  }

  /** The zoom on screen, or the one a running glide ends on. */
  #currentZoom(): number {
    return this.#glideTarget?.zoom ?? this.zoom;
  }

  /** The diagram point in the middle of the view, where keyboard adds go. */
  viewCenter(): { x: number; y: number } {
    const rect = this.viewRect();
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  }

  zoomIn(): void {
    const next = zoomSteps.find((step) => step > this.#currentZoom() + 0.001);
    if (next !== undefined) {
      this.zoomTo(next);
    }
  }

  zoomOut(): void {
    const next = [...zoomSteps].reverse().find((step) => step < this.#currentZoom() - 0.001);
    if (next !== undefined) {
      this.zoomTo(next);
    }
  }

  /** Zooms around the middle of the view. */
  zoomTo(zoom: number): void {
    this.noteOwnMove();
    const center = this.viewCenter();
    const nextZoom = clampZoom(zoom);
    this.#move({
      x: this.width / 2 - center.x * nextZoom,
      y: this.height / 2 - center.y * nextZoom,
      zoom: nextZoom,
    });
  }

  /**
   * Shows the whole box with the design preview's margins, at 100% at most and `lowestFitZoom` at
   * least, centred as the preview centres it (CV-17.1). Opening a diagram fits at once (`isInstant`), so a glide never runs into the first
   * pan or zoom.
   */
  fitTo(bounds: Rect | null, isInstant = false, lowestZoom = lowestFitZoom): void {
    if (!isInstant) {
      this.noteOwnMove();
    }
    const move = (viewport: Viewport) => (isInstant ? this.#jump(viewport) : this.#move(viewport));
    if (!bounds || this.width === 0 || this.height === 0) {
      move({ x: this.width / 2, y: this.height / 2, zoom: 1 });
      return;
    }
    const zoom = clampZoom(
      Math.min(
        1,
        Math.max(
          lowestZoom,
          Math.min(
            (this.width - fitMarginAcross * 2) / Math.max(bounds.w, 1),
            (this.height - fitMarginDown * 2) / Math.max(bounds.h, 1),
          ),
        ),
      ),
    );
    move({
      x: this.width / 2 - (bounds.x + bounds.w / 2) * zoom,
      y: this.height / 2 - (bounds.y + bounds.h / 2 + fitCentreLift) * zoom,
      zoom,
    });
  }

  /** The first view of a diagram that has no saved one. */
  openOn(bounds: Rect | null): void {
    this.fitTo(bounds, true, this.opensWhole ? minimumZoom : lowestFitZoom);
  }

  /**
   * Puts a box in the middle of the view at the current zoom. It glides at any distance, as the
   * design preview does, except to a box far away in a large diagram.
   */
  centerOn(box: Rect): void {
    this.noteOwnMove();
    const zoom = this.#currentZoom();
    const target = {
      x: this.width / 2 - (box.x + box.w / 2) * zoom,
      y: this.height / 2 - (box.y + box.h / 2) * zoom,
      zoom,
    };
    this.#goTo(target);
  }

  /** Shows a whole box as large as it fits, such as pins that part there (DS-13.4). */
  showArea(area: Rect): void {
    this.noteOwnMove();
    this.followArea(area);
  }

  /**
   * Goes back at once to a view of `viewToKeep`, whatever size the canvas had then. It is noted here
   * too: a canvas that is away, or leaves the page before it has moved, comes back at this view.
   */
  showView(view: Viewport): void {
    this.noteOwnMove();
    this.update(view);
    if (this.#driver === null) {
      clearTimeout(this.#saveTimer ?? undefined);
      this.#save();
    }
    this.#jump(view);
  }

  /** Shows all of what the followed person sees, as large as it fits, in the middle (RT-08.2). */
  followArea(area: Rect): void {
    if (this.width === 0 || this.height === 0 || area.w <= 0 || area.h <= 0) {
      return;
    }
    const zoom = clampZoom(Math.min(this.width / area.w, this.height / area.h));
    this.#goTo({
      x: this.width / 2 - (area.x + area.w / 2) * zoom,
      y: this.height / 2 - (area.y + area.h / 2) * zoom,
      zoom,
    });
  }

  /** Glides there, except far away in a large diagram. */
  #goTo(target: Viewport): void {
    const isFar =
      Math.abs(target.x - this.x) > this.width * longestGlideInScreens ||
      Math.abs(target.y - this.y) > this.height * longestGlideInScreens;
    if (isFar && this.#driver?.isLargeDiagram()) {
      // The canvas takes its drawing away first; until then the view counts as being there.
      this.#headFor(target, 0);
    } else {
      this.#move(target);
    }
  }

  /**
   * Puts a diagram point in the middle of the view at once, at the current zoom: the minimap's
   * click and drag (CV-04.2), which follows the pointer, so it never glides.
   */
  jumpTo(diagramX: number, diagramY: number): void {
    this.noteOwnMove();
    const zoom = this.#currentZoom();
    this.#jump({
      x: this.width / 2 - diagramX * zoom,
      y: this.height / 2 - diagramY * zoom,
      zoom,
    });
  }

  #move(viewport: Viewport): void {
    const duration = prefersReducedMotion() ? 0 : glideMilliseconds;
    if (duration === 0) {
      this.#jump(viewport);
      return;
    }
    this.#headFor(viewport, duration);
  }

  #headFor(viewport: Viewport, duration: number): void {
    this.#glideTarget = viewport;
    if (this.#glideTimer) {
      clearTimeout(this.#glideTimer);
    }
    this.#glideTimer = setTimeout(() => (this.#glideTarget = null), glideMilliseconds + 50);
    this.#driver?.setViewport(viewport, duration);
  }

  #jump(viewport: Viewport): void {
    this.#glideTarget = null;
    this.#driver?.setViewport(viewport, 0);
  }

  #save({ x, y, zoom }: Viewport = this): void {
    this.#saveTimer = null;
    if (this.#diagramId === null) {
      return;
    }
    try {
      this.#rememberedValues?.setItem(storageKey(this.#diagramId), JSON.stringify({ x, y, zoom }));
    } catch {
      // Storage can be blocked; the view then starts with fit to view next time.
    }
  }
}

export function provideViewportState(viewport: ViewportState): ViewportState {
  return setContext(contextKey, viewport);
}

export function useViewportState(): ViewportState {
  return getContext<ViewportState>(contextKey);
}
