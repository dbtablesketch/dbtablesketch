// What a person may do with the proposals of a diagram (PR-07), as the server decides it: the panel
// offers nothing else.
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { Proposal } from "./proposal.ts";

/** Who looks at the panel, and with which level on the diagram. */
export type ProposalReader = { userId: string; level: AccessLevel };

/**
 * Why nobody decides here any more, whatever the level was: the diagram is out of reach, or another
 * account signed in in this browser.
 */
export type ProposalsEnd = "access_ended" | "other_account";

/** Apply, decline and reopen. */
export const canDecide = ({ level }: Pick<ProposalReader, "level">): boolean =>
  level === "edit" || level === "admin";

/** With comment only what one's own token sent. */
export function canDeleteProposal(
  reader: ProposalReader,
  { sentBy }: Pick<Proposal, "sentBy">,
): boolean {
  return canDecide(reader) || (reader.level === "comment" && sentBy?.id === reader.userId);
}
