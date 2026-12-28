// The address of a discussion (DS-02.5): the diagram's page with the discussion's id. The editor reads
// it before the panel is loaded, so nothing here belongs to the panel.

const discussionSearchParameter = "discussion";
const uuidForm = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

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
  const address = new URL(href);
  const asked = address.searchParams.get(discussionSearchParameter);
  if (asked === null) {
    return null;
  }
  address.searchParams.delete(discussionSearchParameter);
  return { asked, address };
}

/** Whether this can be the id of a discussion. An address can hold anything, and no other goes out. */
export function isThreadId(text: string): boolean {
  return uuidForm.test(text);
}
