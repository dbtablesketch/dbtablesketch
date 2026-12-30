// The address of a discussion (DS-02.5): the diagram's page with the discussion's id. The editor reads
// it before the panel is loaded, so nothing here belongs to the panel.

import { isUuid, takeAskedSearchParameter } from "#lib/features/shell/asked-search-parameter.ts";

const discussionSearchParameter = "discussion";

export function discussionAddress(diagramAddress: URL, threadId: string): URL {
  const address = new URL(diagramAddress);
  address.searchParams.set(discussionSearchParameter, threadId);
  return address;
}

/**
 * The discussion an address asks for, as it stands there, and the address without it; null when it
 * asks for none.
 */
export function takeAskedDiscussion(href: string): { asked: string; address: URL } | null {
  return takeAskedSearchParameter(href, discussionSearchParameter);
}

/** Whether this can be the id of a discussion. An address can hold anything, and no other goes out. */
export const isThreadId = isUuid;
