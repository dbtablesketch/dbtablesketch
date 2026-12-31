// What a screen reader is told of the proposals that come into the open list (PR-02.5): those sent while
// the panel is there, and none that were in the list before or come with Show more.
import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

import type { Proposal, ProposalListName, ProposalListView } from "./proposal.ts";

type ListedProposal = Pick<Proposal, "id" | "title" | "createdAt">;

export class NewProposals {
  /** When the newest one was sent that is known, null before the first look at the open list. */
  #newestTime: number | null = null;
  #knownIds: ReadonlySet<string> = new Set();

  /** Looks at the list that shows, and answers what there is to say of it, or null. */
  take(listName: ProposalListName, list: ProposalListView): string | null {
    if (listName !== "open" || list.kind !== "ready") {
      // What came until it shows again is seen then, with the rest of the list.
      this.#newestTime = null;
      return null;
    }
    const proposals: readonly ListedProposal[] = list.proposals;
    const newestTime = this.#newestTime;
    const arrived =
      newestTime === null
        ? []
        : proposals.filter(
            ({ id, createdAt }) => Date.parse(createdAt) >= newestTime && !this.#knownIds.has(id),
          );
    this.#newestTime = Math.max(
      newestTime ?? 0,
      ...proposals.map(({ createdAt }) => Date.parse(createdAt)),
    );
    this.#knownIds = new Set(proposals.map(({ id }) => id));
    const [first] = arrived;
    if (first === undefined) {
      return null;
    }
    return arrived.length === 1
      ? proposalMessages.newProposal(first.title)
      : proposalMessages.newProposals(arrived.length);
  }
}
