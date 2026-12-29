// Whom the person may mention in the open diagram (DS-09.2). It is read when the first `@` is typed, and
// again after the panel was opened anew.
import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

export class MentionablePeople {
  /** By their names; none until they are read. */
  people = $state.raw<readonly DiscussionParticipant[]>([]);

  readonly #readPeople: () => Promise<DiscussionParticipant[]>;
  /** The reading that counts, null when the next `@` is to read them. */
  #reading: Promise<DiscussionParticipant[]> | null = null;

  constructor(readPeople: () => Promise<DiscussionParticipant[]>) {
    this.#readPeople = readPeople;
  }

  /** Reads them unless that was done. After a failure the next call tries again. */
  async read(): Promise<void> {
    if (this.#reading !== null) {
      return;
    }
    const reading = this.#readPeople();
    this.#reading = reading;
    try {
      const people = await reading;
      if (this.#reading === reading) {
        this.people = people.toSorted((first, second) => first.name.localeCompare(second.name));
      }
    } catch {
      // The person goes on writing: without the names an `@` is text.
      if (this.#reading === reading) {
        this.#reading = null;
      }
    }
  }

  /** Reads them anew at the next `@`. Those known stay until then. */
  forget(): void {
    this.#reading = null;
  }
}
