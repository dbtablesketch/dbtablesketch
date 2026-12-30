// What the Proposals tab of the editor needs, in one import: the panel, its requests and its state, and
// who is signed in (PR-02.5).
import { messages } from "#lib/i18n/en.ts";
import { proposalRequestMessages } from "#lib/i18n/proposal-command-messages.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { ProposalsClient } from "#lib/server-api/proposals-client.ts";

import type { OpenProposalCount } from "./open-proposal-count.svelte.ts";
import ProposalsPanel from "./proposals-panel.svelte";
import { ProposalsState } from "./proposals-state.svelte.ts";

export type OpenedProposals = {
  ProposalsPanel: typeof ProposalsPanel;
  proposals: ProposalsState;
  /** Who decides here. */
  userId: string;
};

/** What the panel gets from the editor. */
export type ProposalsSurroundings = {
  /** The number on the tab, which the panel keeps up to date. */
  openCount: OpenProposalCount;
  canRead: () => boolean;
};

export async function openProposals(
  diagramId: string,
  { openCount, canRead }: ProposalsSurroundings,
): Promise<OpenedProposals> {
  const user = await new AuthClient(messages.accountPages).currentUser();
  if (user === null) {
    // `scripts/bundle-size.ts` finds the panel's state by this text.
    throw new Error("Nobody is signed in to read proposals.");
  }
  return {
    ProposalsPanel,
    proposals: new ProposalsState({
      requests: new ProposalsClient(diagramId, proposalRequestMessages),
      userId: user.id,
      canRead,
      unexpectedAnswer: proposalRequestMessages.unexpectedAnswer,
      openCount,
    }),
    userId: user.id,
  };
}
