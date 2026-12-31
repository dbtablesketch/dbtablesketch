// Whether the change of each finding can be applied to the diagram as it is now (AI-04.5): the open cards
// are checked again after every change of the diagram, by whomever, while the panel is shown. One after
// the other, so that the core has time for the person between two of them, and seldom.
import type { AnswerChanges } from "./assistant-chat-state.svelte.ts";
import type { FindingCheck, FindingPlace } from "./assistant-chat.ts";

/** From the end of one round of checks to the next one, and longer after a round that took longer. */
export const shortestPauseMilliseconds = 1000;

export type FindingChecksPorts = {
  /** The findings that can have Apply: with a change, and not dismissed. */
  places: () => readonly FindingPlace[];
  /** Null for a finding that is not there any more, or has no change. */
  changesOf: (place: FindingPlace) => AnswerChanges | null;
  /** Tries a change on the open diagram, and lists what it does if that is asked for. */
  check: (changes: AnswerChanges, isListed: boolean) => Promise<FindingCheck>;
  /** Calls the listener after every change of the diagram, and gives what stops it. */
  followDiagram: (listener: () => void) => () => void;
};

const keyOf = ({ answerId, position }: FindingPlace) => `${answerId} ${position}`;

export class FindingChecks {
  readonly #ports: FindingChecksPorts;
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- each change makes another one
  #checks = $state.raw<ReadonlyMap<string, FindingCheck>>(new Map());
  /** The findings whose card is open, which lists their changes. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page is drawn from it
  readonly #listedKeys = new Set<string>();
  /** The number of the last check of each finding, whose answer counts whatever comes later. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page is drawn from it
  readonly #lastNumbers = new Map<string, number>();
  #checkCount = 0;
  #stopFollowing: (() => void) | null = null;
  #isChecking = false;
  /** Whether the diagram or the findings changed after the last round began. */
  #isOutdated = false;
  #nextRoundAt = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ports: FindingChecksPorts) {
    this.#ports = ports;
  }

  /** What the last check of a finding said; null before the first one. */
  checkOf(place: FindingPlace): FindingCheck | null {
    return this.#checks.get(keyOf(place)) ?? null;
  }

  /** Checks every finding now and after each change, until the function it gives is called. */
  follow(): () => void {
    this.#stopFollowing?.();
    const stopFollowingDiagram = this.#ports.followDiagram(() => this.noteChange());
    const stop = () => {
      stopFollowingDiagram();
      if (this.#stopFollowing === stop) {
        this.#stopFollowing = null;
        clearTimeout(this.#timer);
      }
    };
    this.#stopFollowing = stop;
    this.noteChange();
    return stop;
  }

  /** Lists the changes of a finding too, and at once, until the function it gives is called. */
  list(place: FindingPlace): () => void {
    this.#listedKeys.add(keyOf(place));
    void this.check(place);
    return () => this.#listedKeys.delete(keyOf(place));
  }

  /** The diagram is another one, or the findings are. */
  noteChange(): void {
    this.#isOutdated = true;
    this.#checkLater();
  }

  async check(place: FindingPlace): Promise<void> {
    const changes = this.#ports.changesOf(place);
    if (changes === null) {
      return;
    }
    const key = keyOf(place);
    const number = ++this.#checkCount;
    this.#lastNumbers.set(key, number);
    const check = await this.#ports.check(changes, this.#listedKeys.has(key));
    if (this.#lastNumbers.get(key) === number) {
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never changed
      this.#checks = new Map(this.#checks).set(key, check);
    }
  }

  #checkLater(): void {
    if (this.#stopFollowing === null || !this.#isOutdated || this.#isChecking) {
      return;
    }
    clearTimeout(this.#timer);
    const wait = Math.max(0, this.#nextRoundAt - Date.now());
    this.#timer = setTimeout(() => void this.#checkAll(), wait);
  }

  async #checkAll(): Promise<void> {
    this.#isChecking = true;
    this.#isOutdated = false;
    const startedAt = Date.now();
    const places = this.#ports.places();
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- gone at the end of this call
    this.#forgetAllBut(new Set(places.map(keyOf)));
    for (const place of places) {
      if (this.#stopFollowing === null) {
        break;
      }
      await this.check(place);
    }
    this.#isChecking = false;
    const endedAt = Date.now();
    this.#nextRoundAt = endedAt + Math.max(shortestPauseMilliseconds, endedAt - startedAt);
    this.#checkLater();
  }

  #forgetAllBut(keys: ReadonlySet<string>): void {
    if ([...this.#checks.keys()].some((key) => !keys.has(key))) {
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never changed
      this.#checks = new Map([...this.#checks].filter(([key]) => keys.has(key)));
    }
    for (const key of [...this.#lastNumbers.keys()].filter((known) => !keys.has(known))) {
      this.#lastNumbers.delete(key);
    }
  }
}
