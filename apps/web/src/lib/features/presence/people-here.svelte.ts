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

  readonly #timers: PresenceTimers;
  /** In the order of joining, the own connection too. Not reactive: `#show` says what is new. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #tabs = new Map<Id, PersonTab>();
  #ownUserId: Id = "";
  #heardCount = 0;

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

  /** There is no connection any more, so nobody knows who is here. */
  clear(): void {
    this.#forgetTabs([...this.#tabs.keys()]);
    this.#show();
  }

  /** What the person sees of the canvas, in the tab that was heard of last; null without a canvas. */
  viewOf(userId: Id): LivePosition["view"] {
    let latest: PersonTab | null = null;
    for (const tab of this.#tabs.values()) {
      const isTheirs = tab.person.user_id === userId && tab.person.view !== null;
      if (isTheirs && (latest === null || tab.heardNumber > latest.heardNumber)) {
        latest = tab;
      }
    }
    return latest?.person.view ?? null;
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
  }
}
