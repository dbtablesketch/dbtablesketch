// The design preview's Proposals tab, only where the build has the panel: the build's constants are read
// here, as in load-preview-discussions.ts, so the static build has none of it.
import { proposalCommandMessages } from "#lib/i18n/proposal-command-messages.ts";

function createAccess(viewName: string) {
  /** One state for the page, which stays while another tab is open. */
  const loaded = Promise.all([
    import("./preview-proposals.svelte.ts"),
    import("#lib/features/proposals/proposals-panel.svelte"),
    import("#lib/features/proposals/proposal-review-head.svelte"),
    import("./preview-proposal-review.ts"),
  ]).then(
    ([
      { PreviewProposals },
      { default: ProposalsPanel },
      { default: ProposalReviewHead },
      { tryPreviewProposal },
    ]) => ({
      ProposalsPanel,
      ProposalReviewHead,
      tryPreviewProposal,
      proposals: new PreviewProposals(viewName),
    }),
  );
  return {
    label: proposalCommandMessages.proposals,
    openNote: proposalCommandMessages.open,
    loadTab: () => loaded,
  };
}

export const createPreviewProposalsAccess =
  __APP_MODE__ === "server" || import.meta.env.MODE === "development" ? createAccess : undefined;
