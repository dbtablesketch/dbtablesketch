// Following a person (RT-08): the canvas stays with what they see until this person stops it, moves the
// canvas themselves, or the other one is gone. The view is in every presence message, so it all happens
// here and nothing of it is stored. While they present this person presents along (RT-08.4), and nobody
// follows in a circle (RT-08.5).
import { untrack } from "svelte";

import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import type { PeopleHere } from "./people-here.svelte.ts";
import { presenceMessages, type PlaceAwayFromCanvas } from "./presence-messages.ts";
import type { PresentPerson } from "./present-people-list.ts";
import { whoFollowsWhom, whyNotFollowed } from "./who-follows-whom.ts";

/** Presentation mode, as following begins and ends it. */
export type PresentingAlong = {
  isPresenting: () => boolean;
  /** Whether it could begin now: nothing lies over the editor. Read in a reaction. */
  canStart: () => boolean;
  /** Begins it without a move of the canvas, which has the followed person's view. */
  start: () => void;
  stop: () => void;
};

export type FollowedPersonOptions = {
  others: PeopleHere;
  viewport: ViewportState;
  /** Whether a canvas is on the page; read in a reaction. */
  isCanvasOnPage: () => boolean;
  presentation: PresentingAlong;
  /** Says why following ended by itself. */
  tell: (message: string) => void;
};

export class FollowedPerson {
  readonly #options: FollowedPersonOptions;
  #followed = $state.raw<PresentPerson | null>(null);
  /** Whether following began the presentation, so that its end is the followed person's too. */
  #isPresentingAlong = false;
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
      $effect(() => {
        void [this.#followed, others.isWatchedPresenting, options.presentation.canStart()];
        untrack(() => this.presentAlong());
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

  /** Presents while they do, and goes back when they stop. Who presented before goes on with it. */
  presentAlong(): void {
    const { others, presentation } = this.#options;
    const doTheyPresent = this.#followed !== null && others.isWatchedPresenting;
    if (!doTheyPresent) {
      this.#goBack();
    } else if (!presentation.isPresenting() && presentation.canStart()) {
      this.#isPresentingAlong = true;
      presentation.start();
    }
  }

  get followed(): PresentPerson | null {
    return this.#followed;
  }

  /** Where they are while they have no canvas in front of them; null at the canvas. */
  get whereTheyAre(): PlaceAwayFromCanvas | null {
    return this.#followed === null ? null : this.#options.others.watchedPlaceAway;
  }

  /** Why the person cannot be followed (RT-08.5); null when they can. */
  whyNotFollowed(person: PresentPerson): string | null {
    const { ownUserId, followings, people } = this.#options.others;
    return whyNotFollowed(person, ownUserId, followings, people);
  }

  /**
   * Follows the person, in place of whoever was followed. Somebody who has just left is not followed,
   * and neither is somebody who began to follow this person meanwhile.
   */
  follow({ userId }: PresentPerson): void {
    const { others, viewport } = this.#options;
    const person = others.people.find((other) => other.userId === userId);
    if (person === undefined || this.whyNotFollowed(person) !== null) {
      return;
    }
    viewport.startFollowing(() => this.#forget());
    others.watch(userId);
    this.#followed = person;
  }

  /** Ends following alone: a presentation that it began goes on as this person's own. */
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
      this.#leaveCircle(now);
      return;
    }
    if (isConnected) {
      this.#goBack();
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

  /** Two clicks at the same moment can make a circle, which exactly one of its people ends (D3). */
  #leaveCircle(followed: PresentPerson): void {
    const { others, tell } = this.#options;
    const { ownUserId } = others;
    // The server does not tell this person of themselves.
    const everybody = whoFollowsWhom(
      others.followings.map((person) =>
        person.userId === ownUserId ? { ...person, followedUserId: followed.userId } : person,
      ),
    );
    if (everybody.whoStops(ownUserId) !== ownUserId) {
      return;
    }
    const isBetweenTwo = everybody.peopleBetween(followed.userId, ownUserId)?.length === 0;
    this.stop();
    tell(
      isBetweenTwo
        ? presenceMessages.followedInCircle(followed.name)
        : presenceMessages.followedInLargerCircle(followed.name),
    );
  }

  /** Ends the presentation that following began. */
  #goBack(): void {
    if (this.#isPresentingAlong) {
      this.#isPresentingAlong = false;
      this.#options.presentation.stop();
    }
  }

  #forget(): void {
    this.#isPresentingAlong = false;
    this.#followed = null;
    this.#options.others.watch(null);
  }
}
