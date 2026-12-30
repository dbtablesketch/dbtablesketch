// Who is here in the open diagram, for the editor (RT-02): what the live connection says of the others
// goes to PeopleHere, and where this person is goes to the connection. The editor makes one with its
// live connection; the canvas tells it of the pointer, and the code editor of its cursor.
import type {
  LiveBatchMessage,
  LiveCodeEdits,
  LiveJoinedMessage,
  LivePeopleMessage,
  LivePlace,
  LivePosition,
} from "@dbtablesketch/core-protocol";

import { untrack } from "svelte";

import type { CodeSync } from "#lib/features/code-mode/code-sync.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { CodePresence } from "./code-presence.ts";
import { followActions } from "./follow-actions.ts";
import { FollowedPerson, type PresentingAlong } from "./followed-person.svelte.ts";
import { PeopleHere } from "./people-here.svelte.ts";
import { presenceMessages } from "./presence-messages.ts";
import { PresenceSender, type ScreenPoint } from "./presence-sender.ts";
import type { PresentPerson } from "./present-people-list.ts";
import { selectionToSend } from "./sent-selection.ts";

/** Says which point of the diagram is under the pointer; null when it is not over the canvas. */
export type PointOnCanvas = (pointer: ScreenPoint) => { x: number; y: number } | null;

export type DiagramPresenceOptions = {
  send: (position: LivePosition) => void;
  selection: SelectionState;
  viewport: ViewportState;
  /** What this person has in front of them. */
  readPlace: () => LivePlace;
  /** Presentation mode (CV-20), which also begins with that of the followed person. */
  presentation: Omit<PresentingAlong, "canStart">;
  /** Shows a short message. */
  tell: (message: string) => void;
  /** Runs `show` with a canvas on the page. */
  withCanvas: (show: () => void) => Promise<void>;
  /** The text in the code editor. */
  codeSync: CodeSync;
  /** Asks the core how that text differs from the server's. */
  readCodeEdits: () => Promise<LiveCodeEdits>;
  /** View > Show other cursors. */
  areOtherCursorsShown: () => boolean;
};

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

export class DiagramPresence {
  readonly others = new PeopleHere();
  /** The cursors in the code. */
  readonly code: CodePresence;
  /** Whose view the canvas stays with (RT-08). */
  readonly following: FollowedPerson;
  readonly #options: DiagramPresenceOptions;
  readonly #sender: PresenceSender;
  /** Set while a canvas is on the page. */
  #pointOnCanvas = $state.raw<PointOnCanvas | null>(null);
  readonly #stopReactions: () => void;

  constructor(options: DiagramPresenceOptions) {
    this.#options = options;
    this.#sender = new PresenceSender({
      readPosition: (pointer) => this.#readPosition(pointer),
      send: options.send,
    });
    this.code = new CodePresence({
      sync: options.codeSync,
      readCodeEdits: options.readCodeEdits,
      areOtherCursorsShown: options.areOtherCursorsShown,
      noteChange: () => this.#sender.noteChange(),
      loadCursors: () => import("./code-cursors.ts"),
    });
    this.following = new FollowedPerson({
      others: this.others,
      viewport: options.viewport,
      isCanvasOnPage: () => this.#pointOnCanvas !== null,
      presentation: {
        ...options.presentation,
        canStart: () => ["canvas", "code"].includes(options.readPlace()),
      },
      tell: options.tell,
    });
    this.#stopReactions = $effect.root(() => {
      $effect(() => {
        void options.areOtherCursorsShown();
        untrack(() => this.code.showOthersAnew());
      });
      $effect(() => {
        const { selection, viewport } = options;
        void [selection.selectedIds, selection.selectedColumnId, selection.selectedRelationshipId];
        void [viewport.x, viewport.y, viewport.zoom, viewport.width, viewport.height];
        void [this.#isCanvasSeen, options.readPlace(), options.presentation.isPresenting()];
        void this.following.followed;
        this.#sender.noteChange();
      });
    });
    document.addEventListener("visibilitychange", this.#leaveWhenHidden);
  }

  /** What the server says of who is here; null when the connection is gone. */
  take(message: LiveJoinedMessage | LivePeopleMessage | null): void {
    if (message === null) {
      this.others.clear();
    } else {
      const hasNewcomer = this.others.take(message);
      if (message.type === "joined") {
        this.#sender.startAnew();
      } else if (hasNewcomer) {
        // They do not know how the code changed since the place in it was told.
        this.#sender.noteChange();
      }
    }
    this.following.takePeople(message !== null);
    const isSomebodyHere = this.others.people.length > 0;
    this.#sender.setSomebodyHere(isSomebodyHere);
    this.code.takeOthers(this.others.codeSelections, isSomebodyHere);
  }

  /** The document has this batch now. */
  takeBatch(message: LiveBatchMessage, isOwn: boolean): void {
    this.code.takeBatch(message, isOwn);
  }

  /** The canvas is on the page, until the returned function is called. */
  attachCanvas(pointOnCanvas: PointOnCanvas): () => void {
    this.#pointOnCanvas = pointOnCanvas;
    return () => {
      if (this.#pointOnCanvas === pointOnCanvas) {
        this.#pointOnCanvas = null;
        this.movePointer(null);
      }
    };
  }

  movePointer(pointer: ScreenPoint | null): void {
    this.#sender.movePointer(pointer);
  }

  /** Why the canvas stays where it is for now; null when it does not (RT-08.4). */
  readonly whyNotShown = ({ userId }: PresentPerson): string | null =>
    this.others.peopleAtCanvas.includes(userId) ? null : presenceMessages.notAtCanvas;

  /** Why the person cannot be followed: they follow this one (RT-08.5). */
  readonly whyNotFollowed = (person: PresentPerson): string | null =>
    this.following.whyNotFollowed(person);

  /** Moves the canvas to what the person sees, and keeps it there (RT-08.1). */
  readonly follow = (person: PresentPerson): void => {
    void this.#options.withCanvas(() => this.following.follow(person));
  };

  readonly stopFollowing = (): void => this.following.stop();

  /** The entries of the command palette. */
  readonly followActions = () =>
    followActions({
      people: this.others.people,
      followedUserId: this.following.followed?.userId ?? null,
      onFollow: this.follow,
      onStop: this.stopFollowing,
      whyNotFollowed: this.whyNotFollowed,
    });

  close(): void {
    this.#stopReactions();
    this.following.close();
    this.code.close();
    document.removeEventListener("visibilitychange", this.#leaveWhenHidden);
    this.#sender.stop();
    this.others.clear();
  }

  get #isCanvasSeen(): boolean {
    return this.#pointOnCanvas !== null && this.#options.readPlace() === "canvas";
  }

  #readPosition(pointer: ScreenPoint | null): LivePosition {
    const { selection, viewport } = this.#options;
    const isCanvasSeen = this.#isCanvasSeen && viewport.width > 0 && viewport.height > 0;
    const point = isCanvasSeen && pointer !== null ? this.#pointOnCanvas!(pointer) : null;
    const view = viewport.viewRect();
    return {
      cursor: point && { x: roundTo(point.x, 0.5), y: roundTo(point.y, 0.5) },
      selection: selectionToSend(selection),
      ...this.code.ownPosition,
      view: isCanvasSeen
        ? {
            x: Math.round(view.x),
            y: Math.round(view.y),
            width: Math.round(view.w),
            height: Math.round(view.h),
          }
        : null,
      place: this.#options.readPlace(),
      is_presenting: this.#options.presentation.isPresenting(),
      following: this.following.followed?.userId ?? null,
    };
  }

  readonly #leaveWhenHidden = (): void => {
    if (document.visibilityState === "hidden") {
      this.movePointer(null);
    }
  };
}
