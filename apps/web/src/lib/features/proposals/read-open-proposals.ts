// The one request about proposals that an editor makes before the panel is opened (PR-02.2). Loaded with
// the first of them, so opening the editor waits for none of it.
import { proposalRequestMessages } from "#lib/i18n/proposal-command-messages.ts";
import { ProposalsClient, type ProposalListPage } from "#lib/server-api/proposals-client.ts";

export const readOpenProposals = (diagramId: string): Promise<ProposalListPage> =>
  new ProposalsClient(diagramId, proposalRequestMessages).listProposals("open", null);
