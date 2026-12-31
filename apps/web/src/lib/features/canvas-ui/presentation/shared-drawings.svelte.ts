// What the others share of their drawings while this person presents (RT-09.2), by the connection it
// comes from. It is kept apart from one's own drawings, so undo, Clear all and the eraser cannot reach it
// (RT-09.4), and it is gone with the connection.
import type {
  Id,
  LiveDrawingNews,
  LiveDrawingsMessage,
  LiveDrawingStep,
} from "@dbtablesketch/core-protocol";

import { browserTimers, type PresenceTimers } from "#lib/features/presence/presence-timers.ts";
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";
import { isSame } from "#lib/state/is-same.ts";

import {
  glidesTo,
  playAfterNews,
  playedUntil,
  type PlayState,
  type StrokeGlides,
  unfinishedGlides,
} from "./drawing-glide.ts";
import type { PersonDrawings } from "./drawing-sharing.ts";
import { applyDrawingSteps } from "./drawing-steps.ts";
import { laserTrailLifetime } from "./presentation-drawing.svelte.ts";

type ConnectionDrawings = Omit<PersonDrawings, "connectionId" | "person" | "glides" | "clock"> & {
  glides: StrokeGlides;
  /** How it is played; null before the first news. */
  play: PlayState | null;
};
type LaserStep = Extract<LiveDrawingStep, { kind: "laser" }>;

/** Runs something with the browser's next picture, which the tests replace. */
export type FrameClock = {
  request: (run: () => void) => number;
  cancel: (frame: number) => void;
};

export type SharedDrawingsOptions = {
  /** Who has the connection; null while nobody has said so yet. */
  personOf: (connectionId: Id) => PresentPerson | null;
  timers?: Pick<PresenceTimers, "now">;
  frames?: FrameClock;
};

const browserFrames: FrameClock = {
  request: (run) => requestAnimationFrame(run),
  cancel: (frame) => cancelAnimationFrame(frame),
};

const noDrawings: ConnectionDrawings = {
  strokes: [],
  draftStroke: null,
  glides: new Map(),
  laserTrail: [],
  laserColor: "red",
  laserSize: "thick",
  play: null,
};

/** The time of the person's clock that shows now. */
const shownTimeOf = ({ play }: ConnectionDrawings, now: number): number =>
  play === null ? now : playedUntil(play.clock, now);

export class SharedDrawings {
  /** What each connection shares, those whose person is not known yet left out. */
  drawings = $state.raw<readonly PersonDrawings[]>([]);
  /** Who shares, once however many tabs they have. */
  sharers = $state.raw<readonly PresentPerson[]>([]);
  /** The time that lasers fade and strokes glide by. It goes on only while one of them does. */
  now = $state(0);

  readonly #options: SharedDrawingsOptions;
  readonly #timers: Pick<PresenceTimers, "now">;
  readonly #frames: FrameClock;
  // Not reactive: `#show` says what is new.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #byConnection = new Map<Id, ConnectionDrawings>();
  /** Whether the first message since the person began to present has come. */
  #hasFirst = false;
  #frame: number | null = null;

  constructor(options: SharedDrawingsOptions) {
    this.#options = options;
    this.#timers = options.timers ?? browserTimers;
    this.#frames = options.frames ?? browserFrames;
  }

  /** The server says what is new. */
  take({ is_first: isFirst, people, left }: LiveDrawingsMessage): void {
    if (isFirst) {
      this.#byConnection.clear();
      this.#hasFirst = true;
    } else if (!this.#hasFirst) {
      // Said before the server heard that the person stopped presenting.
      return;
    }
    for (const connectionId of left) {
      this.#byConnection.delete(connectionId);
    }
    this.now = this.#timers.now();
    for (const news of people) {
      this.#takeNews(news, isFirst);
    }
    this.show();
    this.#keepMoving();
  }

  /** The server tells nothing any more until it begins anew. */
  clear(): void {
    this.#hasFirst = false;
    this.#byConnection.clear();
    if (this.#frame !== null) {
      this.#frames.cancel(this.#frame);
      this.#frame = null;
    }
    this.show();
  }

  /** Who is here may be new: drawings can come before their person. */
  show(): void {
    const drawings = [...this.#byConnection].flatMap(([connectionId, shared]): PersonDrawings[] => {
      const person = this.#options.personOf(connectionId);
      if (person === null) {
        return [];
      }
      const { play, ...drawings } = shared;
      return [{ connectionId, person, ...drawings, clock: play?.clock }];
    });
    if (drawings.length > 0 || this.drawings.length > 0) {
      this.drawings = drawings;
    }
    const sharers = drawings
      .map(({ person }) => person as PresentPerson)
      .filter(
        ({ userId }, place, everybody) =>
          everybody.findIndex((person) => person.userId === userId) === place,
      );
    if (!isSame(sharers, this.sharers)) {
      this.sharers = sharers;
    }
  }

  #takeNews({ connection_id: connectionId, at, steps }: LiveDrawingNews, isFirst: boolean): void {
    const before = this.#byConnection.get(connectionId) ?? noDrawings;
    const strokes = applyDrawingSteps(before.strokes, steps);
    const lasers = steps.filter((step) => step.kind === "laser");
    const { play, strokesStartAt } = playAfterNews(before.play, {
      at,
      strokesBefore: before.strokes,
      strokes,
      laserPlaceTimes: lasers.flatMap(({ laser, way = [] }) => [
        ...way.map((place) => place.at),
        ...(laser === null ? [] : [laser.at]),
      ]),
      now: this.now,
    });
    const glides = isFirst
      ? noDrawings.glides
      : glidesTo(
          strokes,
          {
            strokes: before.strokes,
            // A hidden tab gets no frames, so what is over goes here too.
            glides: unfinishedGlides(before.glides, shownTimeOf(before, this.now)),
          },
          { startsAt: strokesStartAt, endsAt: at },
        );
    const shared: ConnectionDrawings = { ...before, strokes, glides, play };
    this.#byConnection.set(connectionId, lasers.reduce(this.#withLaser, shared));
  }

  /** The trail is made here, of the places that come. */
  readonly #withLaser = (
    shared: ConnectionDrawings,
    { laser, way = [] }: LaserStep,
  ): ConnectionDrawings => {
    if (laser === null) {
      // The trail has yet to be played to its end, where it fades by itself.
      return shared;
    }
    const shownTime = shownTimeOf(shared, this.now);
    const laserTrail = shared.laserTrail.filter(
      ({ time }) => shownTime - time < laserTrailLifetime,
    );
    for (const { x, y, at } of [...way, laser]) {
      // No two places have the same time.
      if (at > (laserTrail.at(-1)?.time ?? -Infinity)) {
        laserTrail.push({ x, y, time: at });
      }
    }
    return { ...shared, laserTrail, laserColor: laser.color, laserSize: laser.size };
  };

  #keepMoving(): void {
    const isMoving = [...this.#byConnection.values()].some(
      ({ laserTrail, glides }) => laserTrail.length > 0 || glides.size > 0,
    );
    if (isMoving && this.#frame === null) {
      this.#frame = this.#frames.request(() => {
        this.#frame = null;
        this.now = this.#timers.now();
        this.#dropFinished();
        this.#keepMoving();
      });
    }
  }

  /** Forgets the places a laser has faded from, and the strokes that are where they go. */
  #dropFinished(): void {
    let isAnyFinished = false;
    for (const [connectionId, shared] of this.#byConnection) {
      const shownTime = shownTimeOf(shared, this.now);
      const laserTrail = shared.laserTrail.filter(
        ({ time }) => shownTime - time < laserTrailLifetime,
      );
      const glides = unfinishedGlides(shared.glides, shownTime);
      if (laserTrail.length < shared.laserTrail.length || glides !== shared.glides) {
        isAnyFinished = true;
        this.#byConnection.set(connectionId, { ...shared, laserTrail, glides });
      }
    }
    if (isAnyFinished) {
      this.show();
    }
  }
}
