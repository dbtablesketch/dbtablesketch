// The people and the threads of the design preview's canvas (`?show=threads`), one for every state of a pin.
import { newObjectId } from "#lib/core";
import type { Place } from "#lib/features/canvas-threads/pin-places.ts";
import { FakeDiscussions } from "#lib/features/discussions/fake-discussions.ts";
import type {
  DiscussionAnchor,
  DiscussionParticipant,
} from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import {
  deletedTableName,
  PreviewCanvasThreads,
  type KnownThread,
  type PreviewThreadPorts,
} from "./preview-canvas-threads.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

const shibbir: DiscussionParticipant = { id: "shibbir", name: "Shibbir" };
const raihan: DiscussionParticipant = { id: "raihan", name: "Raihan" };
const rezaul: DiscussionParticipant = { id: "rezaul", name: "Rezaul" };
const minhaz: DiscussionParticipant = { id: "minhaz", name: "Minhaz" };
const shakib: DiscussionParticipant = { id: "shakib", name: "Shakib" };
const people = [shibbir, raihan, rezaul, minhaz, shakib];

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

type SampleThread = {
  anchor: DiscussionAnchor;
  pin: Place;
  /** Where the pin was when its object was deleted. */
  lastSpot?: Place | null;
  /** The one who starts it, then those who answer. */
  messages: [author: DiscussionParticipant, text: string][];
  /** How long ago it was started. */
  before: number;
  isResolved?: boolean;
};

const free: DiscussionAnchor = { kind: "diagram" };
const sameSpot: Place = { x: 330, y: 660 };

/** What everybody has read already. */
const readThreads: SampleThread[] = [
  {
    anchor: { kind: "table", id: "orders" },
    pin: { x: 200, y: 120 },
    messages: [
      [rezaul, "Which time zone is `placed_at` in?"],
      [shibbir, "UTC, like every other time here."],
      [rezaul, "Then the reports have to convert it."],
    ],
    before: 3 * day,
  },
  {
    anchor: { kind: "table", id: "products" },
    pin: { x: 60, y: 110 },
    messages: [
      [shakib, "Can two products have the same name?"],
      [minhaz, "Yes, only the SKU is unique."],
    ],
    before: 9 * day,
    isResolved: true,
  },
  {
    anchor: { kind: "table", id: "removed-table" },
    pin: { x: 120, y: 60 },
    lastSpot: { x: 960, y: 330 },
    messages: [
      [minhaz, "Are gift cards sold in more than one currency?"],
      [raihan, "Not yet."],
    ],
    before: 6 * day,
  },
  {
    anchor: free,
    pin: sameSpot,
    messages: [[shakib, "Is this where returns will go?"]],
    before: 5 * day,
  },
  {
    anchor: free,
    pin: sameSpot,
    messages: [[minhaz, "This area is for the warehouse team."]],
    before: 4 * day,
    isResolved: true,
  },
];

const newThreads: SampleThread[] = [
  {
    anchor: free,
    pin: { x: 300, y: -60 },
    messages: [
      [raihan, "I would put the tables for returns here, above the orders."],
      [minhaz, "That leaves room for the refunds too."],
    ],
    before: 2 * hour,
  },
  {
    anchor: { kind: "group", id: "catalog" },
    pin: { x: 300, y: 120 },
    messages: [[minhaz, "Should suppliers be a part of the catalog?"]],
    before: hour,
  },
  {
    anchor: free,
    pin: sameSpot,
    messages: [[rezaul, "Two teams want this corner. Who decides?"]],
    before: 40 * minute,
  },
];

/** The threads as Shibbir has them on an own diagram, or Raihan with access to somebody else's. */
export async function createPreviewCanvasThreads(
  diagram: PreviewDiagram,
  level: AccessLevel,
  isConnectingShown: boolean,
  ports: PreviewThreadPorts,
): Promise<PreviewCanvasThreads> {
  const viewer = level === "admin" ? shibbir : raihan;
  // Set back while the samples are written, so each has a time of its own.
  let writtenBefore = 0;
  const server = new FakeDiscussions({ people, now: () => new Date(Date.now() - writtenBefore) });
  const requestsOf = (person: DiscussionParticipant) => server.requestsOf(person, "admin");
  const requests = server.requestsOf(viewer, level);
  const known = new Map<string, KnownThread>();

  async function store({
    anchor,
    pin,
    lastSpot = null,
    messages,
    before,
    isResolved,
  }: SampleThread) {
    const threadId = newObjectId();
    for (const [position, [author, text]] of messages.entries()) {
      writtenBefore = before - position * 10 * minute;
      const message = { messageId: newObjectId(), text };
      if (position === 0) {
        known.set(threadId, { pin, lastSpot, startedBy: author });
        await requestsOf(author).startThread({ threadId, anchor, ...message });
      } else {
        await requestsOf(author).addMessage(threadId, message);
      }
    }
    if (isResolved) {
      await requestsOf(shibbir).setThreadStatus(threadId, "resolved");
    }
  }

  for (const thread of readThreads) {
    await store(thread);
  }
  server.keepLastName("removed-table", deletedTableName);
  // What is there at the first look counts as read, and what comes after it is unread.
  await requests.readSummary();
  for (const thread of newThreads) {
    await store(thread);
  }
  writtenBefore = 0;

  const canvasThreads = new PreviewCanvasThreads(
    diagram,
    { viewer, level, everybody: people },
    { requests, known, isConnectingShown },
    ports,
  );
  await canvasThreads.read();
  return canvasThreads;
}
