// Who else has the diagram open and what they do there (RT-02), from what the server tells of every
// connection. It is kept nowhere else, and is empty while there is no connection. People, selections
// and pointers are told apart, so a pointer that moves wakes nothing but the pointers.
import type {
  Id,
  LiveJoinedMessage,
  LivePeopleMessage,
  LivePosition,
  LivePresentPerson,
} from "@dbtablesketch/core-protocol";

import { isSame } from "#lib/state/is-same.ts";

import type { PlaceAwayFromCanvas } from "./presence-messages.ts";
import {
  colorNumbersOf,
  listOtherCodeSelections,
  listOtherPointers,
  listOtherSelections,
  listPresentPeople,
  type OtherCodeSelection,
  type OtherPointer,
  type OtherSelection,
  type PresentPerson,
} from "./present-people-list.ts";
import { listFollowings, whoFollowsWhom, type PersonFollowing } from "./who-follows-whom.ts";
import { browserTimers, type PresenceTimers } from "./presence-timers.ts";

/** A pointer that has not moved for so long goes (RT-02.2). */
export const stillPointerMilliseconds = 30_000;

/** One connection; somebody with two tabs has two. */
type PersonTab = {
  person: LivePresentPerson;
  /** Tells which tab of a person was heard of last. */
  heardNumber: number;
  /** Runs until the pointer has been still for too long; null without a pointer, and after that. */
  stillTimer: ReturnType<typeof setTimeout> | null;
};

export class PeopleHere {
  /** Everybody else, once however many tabs they have, in the order of joining. */
  people = $state.raw<readonly PresentPerson[]>([]);
  /** The color of everybody who is here, the person themselves too, by their id. */
  // Replaced as a whole, never changed.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  colorNumbers = $state.raw<ReadonlyMap<Id, number>>(new Map());
  selections = $state.raw<readonly OtherSelection[]>([]);
  pointers = $state.raw<readonly OtherPointer[]>([]);
  codeSelections = $state.raw<readonly OtherCodeSelection[]>([]);
  /** The ids of those who have a canvas in front of them. */
  peopleAtCanvas = $state.raw<readonly Id[]>([]);
  /** Whom everybody follows (RT-08.5), in the order of joining, the person themselves too. */
  followings = $state.raw<readonly PersonFollowing[]>([]);
  /** Those of `people` who follow this person. */
  followers = $state.raw<readonly PresentPerson[]>([]);
  /** What the watched person sees (RT-08.2); null without a canvas, or while nobody is watched. */
  watchedView = $state.raw<LivePosition["view"]>(null);
  /** What the watched person has in front of them in place of the canvas. */
  watchedPlaceAway = $state.raw<PlaceAwayFromCanvas | null>(null);

  /** Whether the watched person presents (RT-08.4), in the tab whose view is watched. */
  isWatchedPresenting = $state.raw(false);

  readonly #timers: PresenceTimers;
  /** In the order of joining, the own connection too. Not reactive: `#show` says what is new. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #tabs = new Map<Id, PersonTab>();
  #ownUserId: Id = "";
  #heardCount = 0;
  #watchedUserId: Id | null = null;

  constructor(timers: PresenceTimers = browserTimers) {
    this.#timers = timers;
  }

  /**
   * The server said who is here (`joined`), or what is new of them (`presence`). Tells whether
   * somebody came, who knows only what is said from now on.
   */
  take(message: LiveJoinedMessage | LivePeopleMessage): boolean {
    if (message.type === "joined") {
      this.#forgetTabs([...this.#tabs.keys()]);
      this.#ownUserId = message.user_id;
    } else {
      this.#forgetTabs(message.left);
    }
    const hasNewcomer = message.people.some((tab) => !this.#tabs.has(tab.connection_id));
    for (const person of message.people) {
      this.#note(person);
    }
    this.#show();
    return hasNewcomer;
  }

  get ownUserId(): Id {
    return this.#ownUserId;
  }

  /** Who has the connection; null when it is nobody else's, or not known. */
  personOf(connectionId: Id): PresentPerson | null {
    const userId = this.#tabs.get(connectionId)?.person.user_id;
    return this.people.find((person) => person.userId === userId) ?? null;
  }

  /** There is no connection any more, so nobody knows who is here. */
  clear(): void {
    this.#forgetTabs([...this.#tabs.keys()]);
    this.#show();
  }

  /** Keeps what is watched for this person from now on; null for nobody. */
  watch(userId: Id | null): void {
    this.#watchedUserId = userId;
    this.#showWatched();
  }

  /** What the person sees of the canvas, in the tab that was heard of last; null without a canvas. */
  viewOf(userId: Id): LivePosition["view"] {
    return this.#latestTab(userId, ({ view }) => view !== null)?.view ?? null;
  }

  /** The person's tab that was heard of last, of those that `isWanted`. */
  #latestTab(
    userId: Id,
    isWanted: (person: LivePresentPerson) => boolean = () => true,
  ): LivePresentPerson | null {
    let latest: PersonTab | null = null;
    for (const tab of this.#tabs.values()) {
      const isTheirs = tab.person.user_id === userId && isWanted(tab.person);
      if (isTheirs && (latest === null || tab.heardNumber > latest.heardNumber)) {
        latest = tab;
      }
    }
    return latest?.person ?? null;
  }

  #note(person: LivePresentPerson): void {
    const known = this.#tabs.get(person.connection_id);
    this.#heardCount += 1;
    let stillTimer = known?.stillTimer ?? null;
    if (known === undefined || !isSame(known.person.cursor, person.cursor)) {
      this.#stopTimer(stillTimer);
      stillTimer = person.cursor === null ? null : this.#startTimer(person.connection_id);
    }
    this.#tabs.set(person.connection_id, { person, heardNumber: this.#heardCount, stillTimer });
  }

  #startTimer(connectionId: Id): ReturnType<typeof setTimeout> {
    return this.#timers.setTimer(() => {
      const tab = this.#tabs.get(connectionId);
      if (tab !== undefined) {
        tab.stillTimer = null;
        this.#show();
      }
    }, stillPointerMilliseconds);
  }

  #stopTimer(timer: ReturnType<typeof setTimeout> | null): void {
    if (timer !== null) {
      this.#timers.clearTimer(timer);
    }
  }

  #forgetTabs(connectionIds: readonly Id[]): void {
    for (const connectionId of connectionIds) {
      this.#stopTimer(this.#tabs.get(connectionId)?.stillTimer ?? null);
      this.#tabs.delete(connectionId);
    }
  }

  /** Each list stays the same one while it says the same, so nothing is drawn again for it. */
  #show(): void {
    const tabs = [...this.#tabs.values()];
    const everybody = tabs.map(({ person }) => person);
    const people = listPresentPeople(everybody, this.#ownUserId);
    if (!isSame(people, this.people)) {
      this.people = people;
    }
    const colorNumbers = colorNumbersOf(everybody);
    if (!isSame([...colorNumbers], [...this.colorNumbers])) {
      this.colorNumbers = colorNumbers;
    }
    const selections = listOtherSelections(everybody, this.people);
    if (!isSame(selections, this.selections)) {
      this.selections = selections;
    }
    const withPointer = tabs.filter((tab) => tab.stillTimer !== null);
    const pointers = listOtherPointers(
      withPointer.map(({ person }) => person),
      this.people,
    );
    if (!isSame(pointers, this.pointers)) {
      this.pointers = pointers;
    }
    const codeSelections = listOtherCodeSelections(everybody, this.people);
    if (!isSame(codeSelections, this.codeSelections)) {
      this.codeSelections = codeSelections;
    }
    const peopleAtCanvas = this.people
      .map(({ userId }) => userId)
      .filter((userId) => this.viewOf(userId) !== null);
    if (!isSame(peopleAtCanvas, this.peopleAtCanvas)) {
      this.peopleAtCanvas = peopleAtCanvas;
    }
    this.#showFollowings(tabs);
    this.#showWatched();
  }

  #showFollowings(tabs: readonly PersonTab[]): void {
    const followings = listFollowings(tabs);
    if (!isSame(followings, this.followings)) {
      this.followings = followings;
    }
    const followerIds = whoFollowsWhom(followings).followersOf(this.#ownUserId);
    const followers = this.people.filter(({ userId }) => followerIds.includes(userId));
    if (!isSame(followers, this.followers)) {
      this.followers = followers;
    }
  }

  #showWatched(): void {
    const userId = this.#watchedUserId;
    const tab =
      userId === null
        ? null
        : (this.#latestTab(userId, (person) => person.view !== null) ?? this.#latestTab(userId));
    const view = tab?.view ?? null;
    if (!isSame(view, this.watchedView)) {
      this.watchedView = view;
    }
    // A canvas that has no size yet is a canvas all the same.
    this.watchedPlaceAway =
      tab === null || view !== null || tab.place === "canvas" ? null : tab.place;
    this.isWatchedPresenting = tab?.is_presenting ?? false;
  }
}
