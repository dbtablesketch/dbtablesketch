// Following a person (RT-08): the canvas stays with what they see until this person stops it, moves the
// canvas themselves, or the other one is gone. The view is in every presence message, so it all happens
// here and nothing of it is stored.
import { untrack } from "svelte";

import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import type { PeopleHere } from "./people-here.svelte.ts";
import { presenceMessages, type PlaceAwayFromCanvas } from "./presence-messages.ts";
import type { PresentPerson } from "./present-people-list.ts";

export type FollowedPersonOptions = {
  others: PeopleHere;
  viewport: ViewportState;
  /** Whether a canvas is on the page; read in a reaction. */
  isCanvasOnPage: () => boolean;
  /** Says why following ended by itself. */
  tell: (message: string) => void;
};

export class FollowedPerson {
  readonly #options: FollowedPersonOptions;
  #followed = $state.raw<PresentPerson | null>(null);
  readonly #stopShowing: () => void;

  constructor(options: FollowedPersonOptions) {
    this.#options = options;
    const { others, viewport } = options;
    this.#stopShowing = $effect.root(() => {
      // Again for each new view of theirs, another size of this canvas, and a canvas that comes back.
      $effect(() => {
        void [this.#followed, others.watchedView, viewport.width, viewport.height];
        void options.isCanvasOnPage();
        untrack(() => this.showTheirView());
      });
    });
  }

  /** Moves the canvas to what they see now, if there is a canvas here and there. */
  showTheirView(): void {
    const { others, viewport, isCanvasOnPage } = this.#options;
    const view = others.watchedView;
    if (this.#followed !== null && view !== null && isCanvasOnPage()) {
      viewport.followArea({ x: view.x, y: view.y, w: view.width, h: view.height });
    }
  }

  get followed(): PresentPerson | null {
    return this.#followed;
  }

  /** Where they are while they have no canvas in front of them; null at the canvas. */
  get whereTheyAre(): PlaceAwayFromCanvas | null {
    return this.#followed === null ? null : this.#options.others.watchedPlaceAway;
  }

  /** Follows the person, in place of whoever was followed. Somebody who has just left is not followed. */
  follow({ userId }: PresentPerson): void {
    const { others, viewport } = this.#options;
    const person = others.people.find((other) => other.userId === userId);
    if (person === undefined) {
      return;
    }
    viewport.startFollowing(() => this.#forget());
    others.watch(userId);
    this.#followed = person;
  }

  stop(): void {
    this.#options.viewport.stopFollowing();
    this.#forget();
  }

  /** The people here are new: whoever is followed may be gone, or has another name (RT-08.3). */
  takePeople(isConnected: boolean): void {
    const before = this.#followed;
    if (before === null) {
      return;
    }
    const now = this.#options.others.people.find(({ userId }) => userId === before.userId);
    if (now !== undefined) {
      this.#followed = now;
      return;
    }
    this.stop();
    this.#options.tell(
      isConnected
        ? presenceMessages.followedLeft(before.name)
        : presenceMessages.followedLost(before.name),
    );
  }

  close(): void {
    this.stop();
    this.#stopShowing();
  }

  #forget(): void {
    this.#followed = null;
    this.#options.others.watch(null);
  }
}
