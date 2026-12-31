// The design preview's canvas threads (`?show=threads`, DS-11 to DS-13): a pretend server with a thread for
// every state of a pin, and what is open beside one. The places of the pins are kept here, since the
// pretend server has none, and nothing outlives a reload.
import { SvelteMap } from "svelte/reactivity";

import { newObjectId } from "#lib/core";
import { areaWherePinsPart, gatherPins } from "#lib/features/canvas-threads/gathered-pins.ts";
import { PinMoves } from "#lib/features/canvas-threads/move-pin.svelte.ts";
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
import { threadsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
import {
  discussedObject,
  type DescribeObject,
  type FindObject,
} from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionReader } from "#lib/features/discussions/discussion-rights.ts";
import type { ShownMove } from "#lib/features/discussions/discussion-summary.svelte.ts";
import { DiscussionsState } from "#lib/features/discussions/discussions-state.svelte.ts";
import { tellOfAttaching } from "#lib/features/discussions/tell-of-attaching.ts";
import { tellingOfChanges } from "#lib/features/discussions/telling-of-changes.ts";
import { personColorNumber } from "#lib/features/presence/person-colors.ts";
import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type {
  DiscussionAnchor,
  DiscussionParticipant,
  DiscussionRequests,
  PinnedThread,
} from "#lib/server-api/discussions-client.ts";
import { maximumZoom } from "#lib/state/viewport-state.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewCanvasView } from "./preview-canvas-view.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { findInPreview } from "./preview-discussions.ts";

/** The table of a thread that is not there any more. */
export const deletedTableName = "gift_cards";

/** The thread whose pin `?show=threads-connecting` holds over its table. */
const heldThreadTable = "orders";

export type KnownThread = Pick<PinnedThread, "pin" | "lastSpot" | "startedBy">;

export type PreviewThreadPorts = {
  editor: Pick<
    EditorPreviewState,
    | "areThreadsShown"
    | "isRightPanelOpen"
    | "rightPanelTab"
    | "shownView"
    | "isSplitOffered"
    | "setView"
  >;
  /** Ends the choice of an object for a discussion, before one is chosen for a pin. */
  endOtherChoice: () => void;
};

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
  #storedThreads = $state.raw<readonly PinnedThread[]>([]);
  /** Where pins are shown while the server stores that (DS-13.3). */
  readonly #movedPins = new SvelteMap<string, NewPin>();
  readonly threads: readonly PinnedThread[] = $derived(
    this.#storedThreads.map((thread) => ({ ...thread, ...this.#movedPins.get(thread.id) })),
  );
  readonly unreadCount = $derived(this.threads.filter(({ isUnread }) => isUnread).length);
  /** Where a thread is being started, null when none is. */
  newPin = $state.raw<NewPin | null>(null);
  /** The threads at one spot, of which one can be chosen. */
  gatheredIds = $state.raw<readonly string[] | null>(null);
  /** Whether the menu of the thread is to be open with it, until it is. */
  isMenuWanted = $state(false);
  /** A pin the canvas is to show; another object asks for the same one again. */
  shownPinRequest = $state.raw<{ threadId: string } | null>(null);

  /** The person who looks at the preview. */
  readonly viewer: DiscussionParticipant;
  readonly reader: DiscussionReader;
  readonly isConnectingShown: boolean;
  /** What the Threads tab shows, and the thread in the bubble. */
  readonly state: DiscussionsState;
  /** Moves, connects and frees pins (DS-13.3). */
  readonly pinMoves: PinMoves;

  readonly #diagram: PreviewDiagram;
  readonly #everybody: readonly DiscussionParticipant[];
  readonly #requests: DiscussionRequests;
  readonly #known: Map<string, KnownThread>;
  readonly #editor: PreviewThreadPorts["editor"];

  constructor(
    diagram: PreviewDiagram,
    people: PreviewThreadPeople,
    sample: StoredSample,
    { editor, endOtherChoice }: PreviewThreadPorts,
  ) {
    this.#editor = editor;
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
          lastSpot: null,
          startedBy: viewer,
        });
        return requests.startThread(newThread);
      },
      attachThread: async (threadId, anchor, pin) => {
        const thread = await requests.attachThread(threadId, anchor, pin);
        const before = known.get(threadId);
        if (before !== undefined && pin !== undefined) {
          known.set(threadId, { ...before, pin, lastSpot: null });
        }
        return thread;
      },
    };
    this.state = new DiscussionsState({
      requests: tellingOfChanges(placing, () => void this.read()),
      kind: "canvas_thread",
      makeId: newObjectId,
      unexpectedAnswer: discussionMessages.requests.unexpectedAnswer,
      tellOfAttaching,
      words: canvasThreadMessages.words,
    });
    const opened = {
      discussions: { attachMode: { cancel: endOtherChoice } },
      canvasThreads: this.state,
      canvasThreadWords: canvasThreadMessages.words,
    };
    this.pinMoves = new PinMoves({
      load: async () => opened,
      opened: () => opened,
      summary: { showMoved: (threadId, place) => this.#showMoved(threadId, place) },
      findObject: this.#findObject,
      whenCanvasShown: (then) => void withCanvasShown(editor, then),
      tell: tellOfAttaching,
      // It is all here.
      tellNotLoaded: () => {},
    });
  }

  /** Shows a pin at its new place until what the server has is read again. */
  #showMoved(threadId: string, place: NewPin): ShownMove {
    this.#movedPins.set(threadId, place);
    const isNewest = () => this.#movedPins.get(threadId) === place;
    const forget = () => {
      if (isNewest()) {
        this.#movedPins.delete(threadId);
      }
    };
    return { isNewest, stored: () => void this.read().then(forget), takeBack: forget };
  }

  readonly #findObject: FindObject = (kind, objectId) =>
    findInPreview(this.#diagram, kind, objectId);

  /** Reads what the pins show. */
  async read(): Promise<void> {
    const pages = await Promise.all(
      (["open", "resolved"] as const).map(async (status) => {
        const { threads } = await this.#requests.listThreads(status, null, null);
        return threads.map((thread) => ({ thread, status }));
      }),
    );
    this.#storedThreads = pages.flat().flatMap(({ thread, status }): PinnedThread[] => {
      const { id, anchor, lastAnchorName, answerCount, isUnread } = thread;
      const known = this.#known.get(id);
      return known === undefined
        ? []
        : [{ id, anchor, lastAnchorName, answerCount, isUnread, status, ...known }];
    });
  }

  readonly describeObject: DescribeObject = (anchor, lastAnchorName) => {
    const described = discussedObject(
      anchor,
      this.#findObject,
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

  /** The threads in the bubble, the open one or those that are listed. */
  get threadIdsBesidePin(): readonly string[] {
    return this.gatheredIds ?? (this.openThreadId === null ? [] : [this.openThreadId]);
  }

  /** The open threads, beside their pin or in the Threads tab, whose pins are never hidden (DS-13.5). */
  get #openedThreadIds(): readonly string[] {
    const { isRightPanelOpen, rightPanelTab } = this.#editor;
    const inTab = isRightPanelOpen && rightPanelTab === "threads" ? this.state.openThread : null;
    return inTab === null ? this.threadIdsBesidePin : [...this.threadIdsBesidePin, inTab.id];
  }

  /** The threads that have a spot now, whether their pins are shown or hidden. */
  threadsOn(canvas: PreviewCanvasView): CanvasThread[] {
    const boxOf = (anchor: DiscussionAnchor) => boxOnCanvas(canvas, anchor);
    return threadsOnCanvas(this.threads, this.#findObject, boxOf, this.pinMoves.seenSpots);
  }

  spotOn(canvas: PreviewCanvasView, threadId: string): Place | null {
    const thread = this.threadsOn(canvas).find((one) => one.threadId === threadId);
    return thread === undefined ? null : spotOfPin(thread.pin, boxOnCanvas(canvas, thread.anchor));
  }

  /** The pins that are drawn, in view or not. */
  pinsOn(canvas: PreviewCanvasView): ShownPin[] {
    const threads = this.threadsOn(canvas);
    const shownThreads = this.#editor.areThreadsShown
      ? threads
      : threads.filter(({ threadId }) => this.#openedThreadIds.includes(threadId));
    const pinsAtSpots = placePins(shownThreads, (anchor) => boxOnCanvas(canvas, anchor));
    return gatherPins(pinsAtSpots, canvas.zoom);
  }

  /** What a pin put there is connected to, and its place on that. */
  pinAt(spot: Place, canvas: PreviewCanvasView): NewPin {
    return newPinAt(spot, connectableObjects(canvas), this.#diagram.notes);
  }

  /** Remembers where the pins are, which stay there when their object is deleted (DS-13.2). */
  noteSpots(canvas: PreviewCanvasView): void {
    for (const thread of this.threads) {
      const box = boxOnCanvas(canvas, thread.anchor);
      if (box !== null) {
        this.pinMoves.seenSpots.note(thread, spotOfPin(thread.pin, box));
      }
    }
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
    return held === undefined || box === null ? null : { threadId: held.id, box };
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
    this.newPin = this.pinAt(spot, canvas);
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

  /** Opens the thread of a pin with its menu (D36). Several part or are listed, as by a click. */
  openMenu(pin: ShownPin, canvas: PreviewCanvasView): void {
    this.openPin(pin, canvas);
    this.isMenuWanted = this.openThreadId === pin.threads[0].threadId;
  }

  open(threadId: string): void {
    this.newPin = null;
    this.gatheredIds = null;
    this.isMenuWanted = false;
    void this.state.showBesidePin(threadId);
  }

  /** What was typed stays, and is there again when the thread or another new one is opened. */
  close(): void {
    this.newPin = null;
    this.gatheredIds = null;
    this.isMenuWanted = false;
    this.state.closeBesidePin();
  }

  /** Moves the canvas to the pin of a thread. */
  askToShowPin(threadId: string): void {
    this.shownPinRequest = { threadId };
  }
}

export const boxOnCanvas = (canvas: PreviewCanvasView, anchor: DiscussionAnchor): Box | null =>
  anchor.kind === "diagram" ? null : boxOfObject(canvas, anchor.id);

/** Null for a note, for what was deleted and for a group without tables. */
export const boxOfObject = (canvas: PreviewCanvasView, objectId: string): Box | null =>
  connectableObjects(canvas).find(({ id }) => id === objectId)?.box ?? null;

const connectableObjects = (canvas: PreviewCanvasView): ConnectableObject[] => [
  ...canvas.tables.map(({ id, box }) => ({ kind: "table" as const, id, box })),
  ...canvas.groups.map(({ id, box }) => ({ kind: "group" as const, id, box })),
];
