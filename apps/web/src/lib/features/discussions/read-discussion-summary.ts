// The one request about discussions that an editor makes before the panel is opened (DS-03.7). Loaded
// with the first of them, so opening the editor waits for none of it.
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import { DiscussionsClient, type DiscussionSummary } from "#lib/server-api/discussions-client.ts";

export const readDiscussionSummary = (diagramId: string): Promise<DiscussionSummary> =>
  new DiscussionsClient(diagramId, discussionMessages.requests).readSummary();
