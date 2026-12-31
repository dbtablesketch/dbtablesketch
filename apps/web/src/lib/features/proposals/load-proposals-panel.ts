// The editor's part of proposals, only in the build for a server: the build's constant is read here, so
// the static build has none of it. The panel itself is loaded when its tab is first shown (PR-02.5).
import { proposalCommandMessages } from "#lib/i18n/proposal-command-messages.ts";

import { applyingInEditor } from "./applying-in-editor.ts";
import { EditorProposals, type EditorProposalsPorts } from "./editor-proposals.svelte.ts";
import { takeAskedProposal } from "./proposal-address.ts";
import ProposalsTab from "./proposals-tab.svelte";

export const proposalsInEditor =
  __APP_MODE__ === "server"
    ? {
        label: proposalCommandMessages.proposals,
        openNote: proposalCommandMessages.open,
        ProposalsTab,
        tabWords: proposalCommandMessages,
        /** Reads the link to a proposal (PR-02.3). */
        takeAsked: takeAskedProposal,
        applyingInEditor,
        create: (
          diagramId: string,
          ports: Omit<EditorProposalsPorts, "open" | "readOpenProposals" | "tellApplied">,
        ) =>
          new EditorProposals({
            ...ports,
            readOpenProposals: async () =>
              (await import("./read-open-proposals.ts")).readOpenProposals(diagramId),
            tellApplied: (message, ownUserId) =>
              void import("./tell-applied-proposal.ts")
                .then(({ tellAppliedProposalOf }) =>
                  tellAppliedProposalOf(diagramId, message, ownUserId),
                )
                // Without its chunk the change is there all the same.
                .catch(() => {}),
            open: async (surroundings) =>
              (await import("./open-proposals.ts")).openProposals(diagramId, surroundings),
          }),
      }
    : undefined;
