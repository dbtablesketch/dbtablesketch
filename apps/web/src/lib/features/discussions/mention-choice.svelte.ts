// The people offered in a message field after an `@` (DS-09.1): who is found by what was typed after it,
// and which of them the arrow keys are at. It knows no element.
import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

import type { FieldText } from "./mention-text.ts";
import type { MentionablePeople } from "./mentionable-people.svelte.ts";

/** An `@` with what stands between it and the cursor. */
export type TypedMention = { start: number; end: number; name: string };

/** More are found by typing on. */
const mostOffered = 50;

/** Further back than this no `@` is looked for. */
const longestTypedName = 100;

export class MentionChoice {
  readonly #mentionable: MentionablePeople;
  #typed = $state.raw<TypedMention | null>(null);
  #position = $state(0);
  /** Where the `@` stands whose menu was closed; it stays closed while that one is being typed. */
  #closedAt: number | null = null;

  /** Those offered now. With nobody to offer there is no menu. */
  readonly offered: readonly DiscussionParticipant[] = $derived.by(() =>
    this.#typed === null ? [] : findPeople(this.#mentionable.people, this.#typed.name),
  );

  constructor(mentionable: MentionablePeople) {
    this.#mentionable = mentionable;
  }

  get isOpen(): boolean {
    return this.offered.length > 0;
  }

  /** What is being typed, which the chosen person takes the place of. */
  get typed(): TypedMention | null {
    return this.#typed;
  }

  /** The place in the list of who Enter chooses. */
  get activePosition(): number {
    return Math.min(this.#position, this.offered.length - 1);
  }

  get activePerson(): DiscussionParticipant | null {
    return this.offered[this.activePosition] ?? null;
  }

  /** Looks what is being typed at the cursor, null while text is selected. */
  follow(field: FieldText, cursor: number | null): void {
    const typed = cursor === null ? null : typedMentionAt(field, cursor);
    if (typed?.start !== this.#closedAt) {
      this.#closedAt = null;
    }
    if (typed === null || typed.start === this.#closedAt) {
      this.#typed = null;
      return;
    }
    if (typed.start !== this.#typed?.start || typed.name !== this.#typed.name) {
      this.#position = 0;
    }
    this.#typed = typed;
    void this.#mentionable.read();
  }

  /** To the next one or the one before, from the last to the first and back. */
  move(step: 1 | -1): void {
    const { length } = this.offered;
    if (length > 0) {
      this.#position = (this.activePosition + step + length) % length;
    }
  }

  moveTo(position: number): void {
    this.#position = position;
  }

  /** Until another `@` is typed. */
  close(): void {
    this.#closedAt = this.#typed?.start ?? this.#closedAt;
    this.#typed = null;
  }
}

/** The `@` before the cursor that a name is being typed after, null for none. */
export function typedMentionAt({ text, mentions }: FieldText, cursor: number): TypedMention | null {
  const earliest = Math.max(0, cursor - longestTypedName);
  for (let start = cursor - 1; start >= earliest && text[start] !== "\n"; start -= 1) {
    // One in an address (`ada@example.com`) begins no mention.
    if (text[start] === "@" && !/[\p{L}\p{N}_]$/u.test(text.slice(Math.max(0, start - 2), start))) {
      const name = text.slice(start + 1, cursor);
      const isChosen = mentions.some((mention) => mention.start === start);
      return isChosen || /^\s/.test(name) ? null : { start, end: cursor, name };
    }
  }
  return null;
}

/** Those whose name begins with what was typed, then those whose name holds it. */
export function findPeople(
  people: readonly DiscussionParticipant[],
  typedName: string,
): DiscussionParticipant[] {
  const typed = asCompared(typedName);
  const isBeginning = ({ name }: DiscussionParticipant) => asCompared(name).startsWith(typed);
  const holding = people.filter(({ name }) => asCompared(name).includes(typed));
  return [
    ...holding.filter(isBeginning),
    ...holding.filter((person) => !isBeginning(person)),
  ].slice(0, mostOffered);
}

/** Without capitals and accents, which nobody has to type. */
const asCompared = (name: string): string =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
