// Save as a copy for the changes that a lock refused (DM-12.6), with the real core in a worker.
import { afterEach, expect, test } from "vitest";

import blogText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { openLockedOut } from "./locked-out-changes.ts";

const sessions: CoreSession[] = [];

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const renameTo = (name: string) => ({
  label: "Rename diagram",
  operations: [{ op: "diagram.update" as const, set: { name } }],
});

test("DM-12.6 the document from before the lock is opened, with what was changed after it", async () => {
  const openSession = await startSession();
  await openSession.open(bytesOf(blogText.replace('"locked": false', '"locked": true')));
  const ports = { openSession, startSession };
  const mine = bytesOf(blogText.replace('"name": "Blog"', '"name": "My blog"'));

  const before = await openLockedOut({ bytes: mine, lateChanges: [] }, ports);
  expect(before.diagramName).toBe("My blog");
  const changed = await openLockedOut({ bytes: mine, lateChanges: [renameTo("Later")] }, ports);
  expect(changed.diagramName).toBe("Later");

  // Without one it is the open diagram, unlocked for the change.
  const ofOpen = await openLockedOut({ bytes: null, lateChanges: [renameTo("Later")] }, ports);
  expect(ofOpen.diagramName).toBe("Later");
  expect(ofOpen.isDiagramLocked).toBe(false);
  expect(openSession.isDiagramLocked).toBe(true);
  expect(openSession.diagramName).toBe("Blog");
});
