// The design preview's canvas threads (`?show=threads`, DS-11 to DS-13): a pretend server with a thread for
// every state of a pin, and what is open beside one. The places of the pins are kept here, since the
// server has none yet, and nothing outlives a reload.
import { newObjectId } from "#lib/core";
import { areaWherePinsPart, gatherPins } from "#lib/features/canvas-threads/gathered-pins.ts";
import {
  boxOfPin,
  newPinAt,
  placePins,
  spotOfPin,
  type Box,
  type CanvasThread,
  type ConnectableObject,
  type NewPin,
  type Place,
  type ShownPin,
} from "#lib/features/canvas-threads/pin-places.ts";
import {
  discussedObject,
  type DescribeObject,
} from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionReader } from "#lib/features/discussions/discussion-rights.ts";
import { DiscussionsState } from "#lib/features/discussions/discussions-state.svelte.ts";
import { tellingOfChanges } from "#lib/features/discussions/telling-of-changes.ts";
import { personColorNumber } from "#lib/features/presence/person-colors.ts";
import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type {
  DiscussionAnchor,
  DiscussionParticipant,
  DiscussionRequests,
} from "#lib/server-api/discussions-client.ts";
import { maximumZoom } from "#lib/state/viewport-state.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { PreviewCanvasView } from "./preview-canvas-view.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { findInPreview } from "./preview-discussions.ts";

/** The table of a thread that is not there any more. */
export const deletedTableName = "gift_cards";

/** The thread whose pin `?show=threads-connecting` holds over its table. */
const heldThreadTable = "orders";

export type KnownThread = Pick<CanvasThread, "pin" | "startedBy">;

export type PreviewThreadPeople = {
  /** The person who looks at the preview, with this level. */
  viewer: DiscussionParticipant;
  level: AccessLevel;
  /** In the order of their colors. */
  everybody: readonly DiscussionParticipant[];
};

export type StoredSample = {
  /** Those of the viewer. */
  requests: DiscussionRequests;
  /** What the server does not know of a thread yet, by its id. */
  known: Map<string, KnownThread>;
  isConnectingShown: boolean;
};

export class PreviewCanvasThreads {
  threads = $state.raw<readonly CanvasThread[]>([]);
  readonly unreadCount = $derived(this.threads.filter(({ isUnread }) => isUnread).length);
  /** Where a thread is being started, null when none is. */
  newPin = $state.raw<NewPin | null>(null);
  /** The threads at one spot, of which one can be chosen. */
  gatheredIds = $state.raw<readonly string[] | null>(null);
  /** A pin the canvas is to show; another object asks for the same one again. */
  shownPinRequest = $state.raw<{ threadId: string } | null>(null);

  /** The person who looks at the preview. */
  readonly viewer: DiscussionParticipant;
  readonly reader: DiscussionReader;
  readonly isConnectingShown: boolean;
  /** What the Threads tab shows, and the thread in the bubble. */
  readonly state: DiscussionsState;

  readonly #diagram: PreviewDiagram;
  readonly #everybody: readonly DiscussionParticipant[];
  readonly #requests: DiscussionRequests;
  readonly #known: Map<string, KnownThread>;

  constructor(diagram: PreviewDiagram, people: PreviewThreadPeople, sample: StoredSample) {
    this.#diagram = diagram;
    this.viewer = people.viewer;
    this.reader = { userId: people.viewer.id, level: people.level };
    this.#everybody = people.everybody;
    this.#requests = sample.requests;
    this.#known = sample.known;
    this.isConnectingShown = sample.isConnectingShown;
    const { requests, known } = sample;
    const { viewer } = people;
    const placing: DiscussionRequests = {
      ...requests,
      startThread: (newThread) => {
        known.set(newThread.threadId, {
          pin: this.newPin?.pin ?? { x: 0, y: 0 },
          startedBy: viewer,
        });
        return requests.startThread(newThread);
      },
    };
    this.state = new DiscussionsState({
      requests: tellingOfChanges(placing, () => void this.read()),
      kind: "canvas_thread",
      makeId: newObjectId,
      unexpectedAnswer: discussionMessages.requests.unexpectedAnswer,
    });
  }

  /** Reads what the pins show. */
  async read(): Promise<void> {
    const pages = await Promise.all(
      (["open", "resolved"] as const).map(async (status) => {
        const { threads } = await this.#requests.listThreads(status, null, null);
        return threads.map((thread) => ({ thread, isResolved: status === "resolved" }));
      }),
    );
    this.threads = pages.flat().flatMap(({ thread, isResolved }): CanvasThread[] => {
      const { id: threadId, anchor, answerCount, isUnread } = thread;
      const known = this.#known.get(threadId);
      return known === undefined
        ? []
        : [{ threadId, anchor, answerCount, isUnread, isResolved, ...known }];
    });
  }

  readonly describeObject: DescribeObject = (anchor, lastAnchorName) => {
    const described = discussedObject(
      anchor,
      (kind, objectId) => findInPreview(this.#diagram, kind, objectId),
      lastAnchorName ?? (anchor.kind === "diagram" ? null : deletedTableName),
    );
    return anchor.kind === "diagram"
      ? { ...described, name: canvasThreadMessages.words.wholeDiagram }
      : described;
  };

  /** By their place among the people of the sample. */
  readonly colorNumberOf = (person: DiscussionParticipant | null): number =>
    personColorNumber(
      Math.max(
        0,
        this.#everybody.findIndex(({ id }) => id === person?.id),
      ),
    );

  readonly openThreadId: string | null = $derived.by(() => this.state.threadBesidePin?.id ?? null);

  /** Whether anything is open beside a pin. */
  get isBubbleOpen(): boolean {
    return this.newPin !== null || this.gatheredIds !== null || this.openThreadId !== null;
  }

  pinsOn(canvas: PreviewCanvasView): ShownPin[] {
    const pinsAtSpots = placePins(this.threads, (anchor) => boxOnCanvas(canvas, anchor));
    return gatherPins(pinsAtSpots, canvas.zoom);
  }

  /** What the pins cover, for the badges, which make room for them. */
  pinBoxesOn(canvas: PreviewCanvasView): Box[] {
    return this.pinsOn(canvas).map((pin) => boxOfPin(pin, canvas.zoom));
  }

  /** The pin that is held over its table, for a look at it. */
  connectingOn(canvas: PreviewCanvasView): { threadId: string; box: Box } | null {
    if (!this.isConnectingShown) {
      return null;
    }
    const held = this.threads.find(
      ({ anchor }) => anchor.kind === "table" && anchor.id === heldThreadTable,
    );
    const box = held === undefined ? null : boxOnCanvas(canvas, held.anchor);
    return held === undefined || box === null ? null : { threadId: held.threadId, box };
  }

  /** A click with the Thread tool: a pin there with a field beside it, or away with one that is empty. */
  placeAt(spot: Place, canvas: PreviewCanvasView): void {
    if (this.newPin !== null) {
      if (!this.state.drafts.newCanvasThread.isUnsent) {
        this.close();
      }
      return;
    }
    this.close();
    this.newPin = newPinAt(spot, connectableObjects(canvas), this.#diagram.notes);
    this.state.drafts.newCanvasThread.setAnchor(this.newPin.anchor);
  }

  /** Stores the new thread, whose bubble stays open; false when it was not stored. */
  async send(): Promise<boolean> {
    const started =
      this.newPin === null ? null : await this.state.startCanvasThread(this.newPin.pin);
    if (started === null) {
      return false;
    }
    if (this.newPin !== null) {
      this.newPin = null;
      this.state.showStartedBesidePin(started);
    }
    return true;
  }

  /** Several threads part by zooming in, or are listed where no zoom parts them (DS-13.4). */
  openPin({ threads }: ShownPin, canvas: PreviewCanvasView): void {
    if (threads.length === 1) {
      this.open(threads[0].threadId);
      return;
    }
    this.close();
    const { viewRectangle, zoom } = canvas;
    const area = areaWherePinsPart(
      threads.map(({ pin, anchor }) => spotOfPin(pin, boxOnCanvas(canvas, anchor))),
      { width: viewRectangle.width * zoom, height: viewRectangle.height * zoom },
      maximumZoom,
    );
    if (area !== null) {
      canvas.showArea(area);
      return;
    }
    this.gatheredIds = threads.map(({ threadId }) => threadId);
  }

  open(threadId: string): void {
    this.newPin = null;
    this.gatheredIds = null;
    void this.state.showBesidePin(threadId);
  }

  /** What was typed stays, and is there again when the thread or another new one is opened. */
  close(): void {
    this.newPin = null;
    this.gatheredIds = null;
    this.state.closeBesidePin();
  }

  /** Moves the canvas to the pin of a thread. */
  askToShowPin(threadId: string): void {
    this.shownPinRequest = { threadId };
  }
}

export function boxOnCanvas(canvas: PreviewCanvasView, anchor: DiscussionAnchor): Box | null {
  if (anchor.kind === "diagram") {
    return null;
  }
  return connectableObjects(canvas).find(({ id }) => id === anchor.id)?.box ?? null;
}

const connectableObjects = (canvas: PreviewCanvasView): ConnectableObject[] => [
  ...canvas.tables.map(({ id, box }) => ({ kind: "table" as const, id, box })),
  ...canvas.groups.map(({ id, box }) => ({ kind: "group" as const, id, box })),
];
