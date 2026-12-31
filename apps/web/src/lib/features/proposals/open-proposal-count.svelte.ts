// The number of open proposals on the Proposals tab (PR-02.2). It comes with every answer of a list and
// follows an expiry by itself, as the panel does, so that both say the same (PR-06.1). It is there before
// the panel is loaded, and has none of its words.
import type { Proposal } from "./proposal.ts";
import {
  currentTime,
  millisecondsUntilNextLook,
  proposalStateAt,
  type ExpiringProposal,
} from "./proposal-expiry.ts";

type KnownProposal = ExpiringProposal & Pick<Proposal, "id">;

export class OpenProposalCount {
  #toldCount = $state(0);
  /** Those among the told ones of which it is known when they expire. */
  #known = $state.raw<readonly KnownProposal[]>([]);
  #now = $state.raw(currentTime());

  readonly value: number = $derived.by(() => {
    const closedSince = this.#known.filter(
      (proposal) => proposalStateAt(proposal, this.#now) !== "open",
    );
    return Math.max(0, this.#toldCount - closedSince.length);
  });

  /** Takes in what an answer says, and the open proposals read with it or before it. */
  takeOpen(openCount: number, openProposals: readonly Proposal[]): void {
    this.#now = currentTime();
    this.#toldCount = openCount;
    this.#known = openProposals;
  }

  /** Takes in an answer without open proposals, which counts none that is closed by now. */
  takeCount(openCount: number): void {
    const now = currentTime();
    this.#now = now;
    this.#toldCount = openCount;
    this.#known = this.#known.filter((proposal) => proposalStateAt(proposal, now) === "open");
  }

  /** A proposal is not as it was when the number was told. */
  takeChange(changed: Proposal): void {
    this.#now = currentTime();
    this.#known = this.#known.map((known) => (known.id === changed.id ? changed : known));
  }

  /** Brings the number to this moment, and answers for how long it stays right. */
  lookAtTime(): number {
    this.#now = currentTime();
    return millisecondsUntilNextLook(this.#known, this.#now);
  }

  /** Follows the time. To be called while a component is made. */
  followTime(): void {
    $effect(() => {
      const timer = setTimeout(
        () => this.lookAtTime(),
        millisecondsUntilNextLook(this.#known, this.#now),
      );
      return () => clearTimeout(timer);
    });
  }
}
