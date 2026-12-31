// Says that somebody else applied a proposal (PR-04.3). The live message names no title, so the proposal
// is read for it. Loaded with the first one.
import type { LiveProposalMessage } from "@dbtablesketch/core-protocol";
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";
import { proposalNotices, proposalRequestMessages } from "#lib/i18n/proposal-command-messages.ts";
import { ProposalsClient, type ProposalRequests } from "#lib/server-api/proposals-client.ts";

export type AppliedNews = Pick<LiveProposalMessage, "proposal_id" | "user_name">;

export async function tellAppliedProposal(
  { proposal_id: proposalId, user_name: userName }: AppliedNews,
  ownUserId: string,
  { readProposal }: Pick<ProposalRequests, "readProposal">,
): Promise<void> {
  let title: string;
  try {
    const { proposal } = await readProposal(proposalId);
    if (proposal.state !== "applied" || proposal.closedBy?.id === ownUserId) {
      return;
    }
    title = proposal.title;
  } catch {
    // The change itself is in the diagram, and the list says who applied what.
    return;
  }
  const person = userName.trim() === "" ? liveMessages.somebody : userName;
  toast(proposalNotices.appliedBy(person, title), { duration: 8000, closeButton: true });
}

export const tellAppliedProposalOf = (
  diagramId: string,
  news: AppliedNews,
  ownUserId: string,
): Promise<void> => {
  const requests = new ProposalsClient(diagramId, proposalRequestMessages);
  return tellAppliedProposal(news, ownUserId, {
    readProposal: (proposalId) => requests.readProposal(proposalId),
  });
};
