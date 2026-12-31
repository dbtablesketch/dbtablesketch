// Tells the server what the person draws while they share it (RT-09.2, RT-09.7): at most 10 times a
// second, only what is new since the last message, and the laser with it. It reads the drawing only when
// a message is due. What the server refused is left out until there may be room for it.
import type {
  LiveDrawingMessage,
  LiveDrawingRefusedMessage,
  LiveLaserWayPlace,
} from "@dbtablesketch/core-protocol";

import { browserTimers, type PresenceTimers } from "#lib/features/presence/presence-timers.ts";
import { isSame } from "#lib/state/is-same.ts";

import { applyDrawingSteps, drawingSteps, roundPlace } from "./drawing-steps.ts";
import type {
  DrawingStroke,
  LaserPoint,
  PresentationDrawing,
} from "./presentation-drawing.svelte.ts";

type SentStep = LiveDrawingMessage["steps"][number];
type LaserStep = Extract<SentStep, { kind: "laser" }>;

/** The time from one message to the next. */
export const sendDrawingEveryMilliseconds = 100;
/** How soon it is tried again when the network had not taken the last message. */
export const sendAgainMilliseconds = 20;
/**
 * The time between two places of the laser's way at least. A circle of 150 px in a second stays within
 * a pixel of it.
 */
export const laserPlaceEveryMilliseconds = 24;
/** The most places of the laser in one message, as the server takes them. */
const mostLaserPlaces = 32;
/** The longest message that is sent, in bytes. The server takes 64 KiB. */
export const mostMessageBytes = 60_000;
/** The most characters of a text that the server takes. */
export const mostTextCharacters = 2000;
/** How long nothing is sent after the server took nothing of a message. */
export const refusedWaitMilliseconds = 1000;
/** How long nothing has to be refused before it is no more said that something was. */
export const refusalShownMilliseconds = 1000;

/** What one message says. */
export type SentDrawn = Omit<LiveDrawingMessage, "type">;

export type DrawingSenderOptions = {
  drawing: Pick<
    PresentationDrawing,
    "strokes" | "draftStroke" | "laserTrail" | "color" | "laserSize"
  >;
  /** False when it could not go out now, so nothing of it was sent. */
  send: (drawn: SentDrawn) => boolean;
  /** Whether some of what was drawn is not shared is something else than before. */
  onRefusedChange: (isSomethingRefused: boolean) => void;
  timers?: PresenceTimers;
};

/** What the server has of this connection's drawings. */
type SentDrawing = { strokes: readonly DrawingStroke[]; laser: LaserStep["laser"] };

type RefusedStroke = { code: LiveDrawingRefusedMessage["code"]; text: string | undefined };

const textEncoder = new TextEncoder();
const byteLengthOf = (step: SentStep) => textEncoder.encode(JSON.stringify(step)).length + 1;

/** As many of the steps as one message holds, one at least. */
function stepsForOneMessage(steps: readonly SentStep[]): SentStep[] {
  let bytes = 0;
  const place = steps.findIndex((step, index) => {
    bytes += byteLengthOf(step);
    return index > 0 && bytes > mostMessageBytes;
  });
  return place < 0 ? [...steps] : steps.slice(0, place);
}

const isTextTooLong = ({ text }: DrawingStroke): boolean =>
  text !== undefined && text.length > mostTextCharacters && [...text].length > mostTextCharacters;

/** The places before the newest one that were not told yet, no two of them close together. */
function untoldLaserWay(laserTrail: readonly LaserPoint[], toldUntil: number): LaserPoint[] {
  const way: LaserPoint[] = [];
  let next = laserTrail.at(-1);
  for (let index = laserTrail.length - 2; index >= 0 && next !== undefined; index -= 1) {
    const place = laserTrail[index]!;
    if (place.time <= toldUntil || way.length >= mostLaserPlaces - 1) {
      break;
    }
    if (next.time - place.time >= laserPlaceEveryMilliseconds) {
      way.push(place);
      next = place;
    }
  }
  return way.reverse();
}

export class DrawingSender {
  readonly #options: DrawingSenderOptions;
  readonly #timers: PresenceTimers;
  #isOn = false;
  /** Whether the server has heard that the person presents, before which it takes no drawings. */
  #isKnownToPresent = false;
  #isSomebodyHere = false;
  /** Null while the server has the toggle off. */
  #sent: SentDrawing | null = null;
  #refused: ReadonlyMap<string, RefusedStroke> = new Map();
  #isRefusalTold = false;
  /** A finished stroke never changes, so it is read once. */
  #copies = new WeakMap<DrawingStroke, DrawingStroke>();
  #draftCopy: DrawingStroke | null = null;
  #sendTimer: ReturnType<typeof setTimeout> | null = null;
  #refusalTimer: ReturnType<typeof setTimeout> | null = null;
  /** When the sharing began, from which the times in the messages count. */
  #beganAt = 0;
  /** The time of the newest place of the laser that was told. */
  #laserToldUntil = -Infinity;
  /** Nothing is read or sent before this. */
  #nextAt = -Infinity;

  constructor(options: DrawingSenderOptions) {
    this.#options = options;
    this.#timers = options.timers ?? browserTimers;
  }

  /** The person turned the toggle. */
  setOn(isOn: boolean): void {
    this.#isOn = isOn;
    if (!isOn) {
      this.#forgetRefused();
    }
    this.noteChange();
  }

  /** Whether the server has heard that the person presents; false also for a new connection. */
  setKnownToPresent(isKnownToPresent: boolean): void {
    if (isKnownToPresent === this.#isKnownToPresent) {
      return;
    }
    this.#isKnownToPresent = isKnownToPresent;
    if (!isKnownToPresent) {
      // It has let go of everything.
      this.#sent = null;
      this.#forgetRefused();
      this.#cancelSending();
    }
    this.noteChange();
  }

  /** Whether there is anybody to draw for. What was drawn meanwhile is told to whoever comes. */
  setSomebodyHere(isSomebodyHere: boolean): void {
    this.#isSomebodyHere = isSomebodyHere;
    this.noteChange();
  }

  /** Something of the drawing may be new. */
  noteChange(): void {
    if (this.#sendTimer !== null || !this.#hasReasonToSend()) {
      return;
    }
    this.#sendTimer = this.#timers.setTimer(
      () => this.#sendNow(),
      Math.max(0, this.#nextAt - this.#timers.now()),
    );
  }

  /** The server did not take something (RT-09.7). */
  takeRefusal({ code, stroke_ids: strokeIds }: LiveDrawingRefusedMessage): void {
    if (this.#sent === null) {
      return;
    }
    if (strokeIds.length === 0) {
      // It has nothing of the message, and nobody knows which one that was: it all begins anew.
      this.#sent = null;
      this.#refused = new Map();
      this.#cancelSending();
      this.#nextAt = this.#timers.now() + refusedWaitMilliseconds;
      this.#tellRefusal();
      this.noteChange();
      return;
    }
    const texts = new Map(this.#readStrokes().map(({ id, text }) => [id, text]));
    // What was erased meanwhile needs no room any more.
    const refusedIds = strokeIds.filter((id) => texts.has(id));
    if (refusedIds.length === 0) {
      return;
    }
    this.#refused = new Map([
      ...this.#refused,
      ...refusedIds.map((id) => [id, { code, text: texts.get(id) }] as const),
    ]);
    const strokes = this.#sent.strokes.filter(({ id }) => !refusedIds.includes(id));
    this.#sent = { ...this.#sent, strokes };
    this.#tellRefusal();
  }

  stop(): void {
    this.#isOn = false;
    this.#sent = null;
    this.#cancelSending();
    this.#forgetRefused();
  }

  #hasReasonToSend(): boolean {
    if (!this.#isKnownToPresent) {
      return false;
    }
    return this.#isOn ? this.#isSomebodyHere : this.#sent !== null;
  }

  #sendNow(): void {
    this.#sendTimer = null;
    if (!this.#hasReasonToSend()) {
      return;
    }
    const now = this.#timers.now();
    this.#nextAt = now + sendDrawingEveryMilliseconds;
    if (this.#sent === null) {
      this.#beganAt = now;
      this.#laserToldUntil = -Infinity;
    }
    if (!this.#isOn) {
      if (this.#send([{ kind: "sharing", is_on: false }])) {
        this.#sent = null;
      }
      return;
    }
    const strokes = this.#readStrokes();
    const { refused, goneIds } = this.#refusedAmong(strokes);
    const before: SentDrawing = this.#sent ?? { strokes: [], laser: null };
    const laser = this.#readLaser();
    const allSteps: SentStep[] = [
      ...(this.#sent === null ? [{ kind: "sharing", is_on: true } as const] : []),
      // First, so that it is where the person points even while a large drawing goes out in parts.
      ...(isSame(laser, before.laser) ? [] : [this.#laserStep(laser)]),
      // The server may have the beginning of a stroke that it refused more of.
      ...(goneIds.length > 0 ? [{ kind: "remove_strokes", ids: goneIds } as const] : []),
      ...drawingSteps(
        before.strokes,
        strokes.filter(({ id }) => !refused.has(id)),
      ),
    ];
    const steps = stepsForOneMessage(allSteps);
    if (steps.length > 0) {
      if (!this.#send(steps)) {
        return;
      }
      this.#sent = {
        strokes: applyDrawingSteps(
          before.strokes,
          steps.filter((step) => step.kind !== "sharing"),
        ),
        laser,
      };
      this.#laserToldUntil = this.#options.drawing.laserTrail.at(-1)?.time ?? -Infinity;
    }
    this.#refused = refused;
    if (refused.size > 0) {
      this.#tellRefusal();
    } else if (this.#isRefusalTold && this.#refusalTimer === null) {
      this.#refusalTimer = this.#timers.setTimer(
        () => this.#forgetRefused(),
        refusalShownMilliseconds,
      );
    }
    if (steps.length < allSteps.length) {
      this.noteChange();
    }
  }

  /** While the network has not taken the last message, what is drawn is gathered. */
  #send(steps: SentStep[]): boolean {
    const isSent = this.#options.send({ at: this.#timeInMessage(this.#timers.now()), steps });
    if (!isSent) {
      // As soon as it can go, and not a whole turn later.
      this.#nextAt = this.#timers.now() + sendAgainMilliseconds;
      this.noteChange();
    }
    return isSent;
  }

  /**
   * What is still left out, and the refused strokes that are gone. Once anything is gone there may be
   * room, so the others are tried again, but not one that is too long by itself.
   */
  #refusedAmong(strokes: readonly DrawingStroke[]): {
    refused: Map<string, RefusedStroke>;
    goneIds: string[];
  } {
    const strokesById = new Map(strokes.map((stroke) => [stroke.id, stroke]));
    const goneIds = [...this.#refused.keys()].filter((id) => !strokesById.has(id));
    const hasRoom =
      goneIds.length > 0 || (this.#sent?.strokes ?? []).some(({ id }) => !strokesById.has(id));
    const refused = new Map<string, RefusedStroke>();
    for (const [id, refusal] of this.#refused) {
      const stroke = strokesById.get(id);
      const isStillRefused =
        refusal.code === "stroke_too_long" ||
        (refusal.code === "text_too_long" ? refusal.text === stroke?.text : !hasRoom);
      if (stroke !== undefined && isStillRefused) {
        refused.set(id, refusal);
      }
    }
    for (const stroke of strokes) {
      if (isTextTooLong(stroke)) {
        refused.set(stroke.id, { code: "text_too_long", text: stroke.text });
      }
    }
    return { refused, goneIds };
  }

  /** Every stroke, the one being drawn on top, with its places as they are told. */
  #readStrokes(): DrawingStroke[] {
    const { strokes, draftStroke } = this.#options.drawing;
    const copies = strokes.map((stroke) => {
      const copy = this.#copies.get(stroke) ?? copyOf(stroke);
      this.#copies.set(stroke, copy);
      return copy;
    });
    this.#draftCopy = draftStroke && this.#copyDraft(draftStroke);
    return this.#draftCopy === null ? copies : [...copies, this.#draftCopy];
  }

  /** A pen's stroke only gets more points, so only those are read. */
  #copyDraft(draftStroke: DrawingStroke): DrawingStroke {
    const known = this.#draftCopy;
    const isGrowing = draftStroke.tool === "pen" || draftStroke.tool === "highlighter";
    if (known === null || known.id !== draftStroke.id || !isGrowing) {
      return copyOf(draftStroke);
    }
    const newPoints = draftStroke.points.slice(known.points.length).map(roundPoint);
    return newPoints.length === 0 ? known : { ...known, points: [...known.points, ...newPoints] };
  }

  #readLaser(): LaserStep["laser"] {
    const { laserTrail, color, laserSize } = this.#options.drawing;
    const place = laserTrail.at(-1);
    return place === undefined ? null : { ...this.#placeInMessage(place), color, size: laserSize };
  }

  /** The way goes with it, so that the others see the curve and not only its corners (RT-09.9). */
  #laserStep(laser: LaserStep["laser"]): LaserStep {
    const way = untoldLaserWay(this.#options.drawing.laserTrail, this.#laserToldUntil);
    return {
      kind: "laser",
      laser,
      ...(way.length === 0 ? {} : { way: way.map((place) => this.#placeInMessage(place)) }),
    };
  }

  #placeInMessage(place: LaserPoint): LiveLaserWayPlace {
    return { ...roundPoint(place), at: this.#timeInMessage(place.time) };
  }

  #timeInMessage(time: number): number {
    return Math.max(0, Math.round(time - this.#beganAt));
  }

  #tellRefusal(): void {
    if (this.#refusalTimer !== null) {
      this.#timers.clearTimer(this.#refusalTimer);
      this.#refusalTimer = null;
    }
    if (!this.#isRefusalTold) {
      this.#isRefusalTold = true;
      this.#options.onRefusedChange(true);
    }
  }

  #forgetRefused(): void {
    if (this.#refusalTimer !== null) {
      this.#timers.clearTimer(this.#refusalTimer);
      this.#refusalTimer = null;
    }
    this.#refused = new Map();
    if (this.#isRefusalTold) {
      this.#isRefusalTold = false;
      this.#options.onRefusedChange(false);
    }
  }

  #cancelSending(): void {
    if (this.#sendTimer !== null) {
      this.#timers.clearTimer(this.#sendTimer);
      this.#sendTimer = null;
    }
  }
}

const roundPoint = ({ x, y }: { x: number; y: number }) => ({ x: roundPlace(x), y: roundPlace(y) });

function copyOf({ id, tool, color, width, points, text }: DrawingStroke): DrawingStroke {
  return {
    id,
    tool,
    color,
    width,
    points: points.map(roundPoint),
    ...(text === undefined ? {} : { text }),
  };
}
