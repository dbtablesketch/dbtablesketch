// The command that opens and closes the Proposals tab (PR-02.5), in View and the command palette. Only an
// editor with proposals registers it.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { proposalCommandMessages } from "#lib/i18n/proposal-command-messages.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

export type ProposalCommandPorts = {
  layout: Pick<
    LayoutState,
    "isRightPanelOpen" | "rightPanelTab" | "setRightPanelOpen" | "showRightPanelTab"
  >;
  /** Whether the diagram has proposals now: one that was never saved has none. */
  isOffered: () => boolean;
};

export function createProposalCommands({
  layout,
  isOffered,
}: ProposalCommandPorts): EditorCommand[] {
  const isShown = () => layout.isRightPanelOpen && layout.rightPanelTab === "proposals";
  return [
    {
      id: "view.proposals",
      label: proposalCommandMessages.proposals,
      isAvailable: isOffered,
      isChecked: isShown,
      closesMenu: true,
      run: () => {
        if (isShown()) {
          layout.setRightPanelOpen(false);
        } else {
          layout.showRightPanelTab("proposals");
        }
      },
    },
  ];
}
