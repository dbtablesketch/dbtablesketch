// The address of a discussion (DS-02.5): the diagram's page with the discussion's id.
import { copyText } from "#lib/features/sharing/copy-text.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

export async function copyDiscussionLink(diagramAddress: URL, threadId: string): Promise<void> {
  const address = new URL(diagramAddress);
  address.searchParams.set("discussion", threadId);
  await copyText(address.href, discussionMessages.linkCopy);
}
