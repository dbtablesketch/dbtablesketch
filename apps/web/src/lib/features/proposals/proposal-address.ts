// The address of a proposal (PR-02.3): the diagram's page with the proposal's id, as `/v1` tells it to the
// program that sent it. The editor reads it before the panel is loaded, so nothing here belongs to the
// panel.
import { isUuid, takeAskedSearchParameter } from "#lib/features/shell/asked-search-parameter.ts";

/**
 * The proposal an address asks for, as it stands there, and the address without it; null when it asks
 * for none.
 */
export function takeAskedProposal(href: string): { asked: string; address: URL } | null {
  return takeAskedSearchParameter(href, "proposal");
}

/** Whether this can be the id of a proposal. */
export const isProposalId = isUuid;
