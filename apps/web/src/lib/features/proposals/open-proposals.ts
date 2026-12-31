// What the Proposals tab of the editor needs, in one import: the panel, its requests and its state, and
// who is signed in (PR-02.5).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { ChangeReviewState } from "#lib/features/change-review/change-review-state.svelte.ts";
import { messages } from "#lib/i18n/en.ts";
import { proposalRequestMessages } from "#lib/i18n/proposal-command-messages.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { ProposalsClient } from "#lib/server-api/proposals-client.ts";

import type { ApplyingEditor } from "./apply-proposal.ts";
import type { OpenProposalCount } from "./open-proposal-count.svelte.ts";
import ProposalsPanel from "./proposals-panel.svelte";
import ProposalReviewHead from "./proposal-review-head.svelte";
import { reviewProposal } from "./proposal-review.ts";
import { ProposalsState } from "./proposals-state.svelte.ts";

export type OpenedProposals = {
  ProposalsPanel: typeof ProposalsPanel;
  /** What stands above the changes in a proposal's review. */
  ProposalReviewHead: typeof ProposalReviewHead;
  proposals: ProposalsState;
  /** Who decides here. */
  userId: string;
};

/** What the panel gets from the editor. */
export type ProposalsSurroundings = {
  /** The number on the tab, which the panel keeps up to date. */
  openCount: OpenProposalCount;
  canRead: () => boolean;
  canDecide: () => boolean;
  /** The editor's review of changes, which shows a proposal on the diagram (PR-03). */
  changeReview: () => Pick<ChangeReviewState, "show">;
  applyingEditor: ApplyingEditor;
  /** The address of a version's preview (VH-07.3). */
  versionAddress: (versionId: string) => string;
};

export async function openProposals(
  diagramId: string,
  surroundings: ProposalsSurroundings,
): Promise<OpenedProposals> {
  const { openCount, canRead, canDecide, changeReview, applyingEditor, versionAddress } =
    surroundings;
  const user = await new AuthClient(messages.accountPages).currentUser();
  if (user === null) {
    // `scripts/bundle-size.ts` finds the panel's state by this text.
    throw new Error("Nobody is signed in to read proposals.");
  }
  return {
    ProposalsPanel,
    ProposalReviewHead,
    proposals: new ProposalsState({
      requests: new ProposalsClient(diagramId, proposalRequestMessages),
      userId: user.id,
      canRead,
      canDecide,
      applyingEditor,
      versionAddress,
      tell: (text) => toast(text),
      showReview: (proposalToReview) => reviewProposal(changeReview(), proposalToReview),
      unexpectedAnswer: proposalRequestMessages.unexpectedAnswer,
      openCount,
    }),
    userId: user.id,
  };
}
