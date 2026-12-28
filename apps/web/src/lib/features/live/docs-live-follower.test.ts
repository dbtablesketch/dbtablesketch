// The docs that follow the live connection (RT-04.2): when the page is made to read, and what follows
// the end of a connection.
import { expect, test, vi } from "vitest";

// app-info.ts reads the build's globals, which Vitest does not define.
vi.mock("#lib/app-info.ts", () => ({ appVersion: "0.3.0" }));

import {
  DocsLiveFollower,
  readAtMostEveryMilliseconds,
  readMessageType,
  revisionOf,
} from "./docs-live-follower.ts";
import { FakeLiveConnection } from "./fake-live-connection.ts";
import { closeCodes } from "./live-connection.ts";
import { batchAt, fakeTimer, joinedAt } from "./live-session-steps.ts";

function followerWith() {
  const connection = new FakeLiveConnection();
  const timer = fakeTimer();
  const page = { entityTag: 'W/"4-view"', checkNow: vi.fn() };
  const follower = new DocsLiveFollower("shop", page, { connection, timer });
  follower.start();
  return { follower, connection, timer, page };
}

test("the revision is read from the server's entity tag", () => {
  expect(revisionOf('W/"4-view"')).toBe(4);
  expect(revisionOf('W/"12-admin-AAAAAAAAAAAAAAAAAAAAAA"')).toBe(12);
  expect(revisionOf('"7"')).toBe(7);
  expect(revisionOf(null)).toBe(0);
  expect(revisionOf("of a proxy")).toBe(0);
});

test("a change is not read whole, and every other message is", () => {
  expect(readMessageType('{"type":"batch","operations":[')).toEqual({ type: "batch" });
  const joined = joinedAt(4, "view");
  expect(readMessageType(JSON.stringify(joined))).toEqual(joined);
  expect(readMessageType("{")).toBeNull();
});

test("RT-04.2 a change makes the page read, and many at once make it read twice", () => {
  const { connection, timer, page } = followerWith();
  connection.accept();
  expect(connection.sentMessages).toEqual([{ type: "join", revision: 4, app_version: "0.3.0" }]);
  connection.tell(joinedAt(4, "view"));
  expect(page.checkNow).not.toHaveBeenCalled();

  for (let revision = 5; revision < 25; revision += 1) {
    connection.tell(batchAt(revision, `change ${revision}`));
  }
  expect(page.checkNow).toHaveBeenCalledTimes(1);
  timer.advance(readAtMostEveryMilliseconds);
  expect(page.checkNow).toHaveBeenCalledTimes(2);
  timer.advance(readAtMostEveryMilliseconds);
  expect(page.checkNow).toHaveBeenCalledTimes(2);
  connection.tell(batchAt(25, "later"));
  expect(page.checkNow).toHaveBeenCalledTimes(3);
});

test("RT-04.2 a lost connection is opened again at the revision on the page", () => {
  const { connection, timer, page } = followerWith();
  connection.accept();
  connection.tell(joinedAt(4, "view"));
  connection.end();
  page.entityTag = 'W/"6-view"';
  timer.advance(timer.nextDelay ?? 0);
  connection.accept();
  expect(connection.sentMessages.at(-1)).toMatchObject({ type: "join", revision: 6 });

  // The server has no batches from there, so the page reads and joins behind what it read.
  connection.tell({ type: "reload_needed" });
  expect(page.checkNow).toHaveBeenCalledTimes(1);
  expect(connection.isInUse).toBe(false);
  expect(timer.nextDelay).not.toBeNull();
});

test("RT-04.2 the page asks as before where a new connection would end the same way", () => {
  for (const [code, readCount] of [
    [closeCodes.unreadableMessage, 0],
    [closeCodes.signedOut, 0],
    // To say that the diagram is not there.
    [closeCodes.diagramMissing, 1],
  ] as const) {
    const { connection, timer, page } = followerWith();
    connection.accept();
    connection.end(code);
    expect(timer.nextDelay).toBeNull();
    expect(page.checkNow).toHaveBeenCalledTimes(readCount);
  }
  const updated = followerWith();
  updated.connection.accept();
  updated.connection.tell({ type: "reload_needed", app_version: "0.4.0" });
  expect(updated.timer.nextDelay).toBeNull();
  expect(updated.connection.isInUse).toBe(false);
});

test("docs that were left read and connect no more", () => {
  const { follower, connection, timer, page } = followerWith();
  connection.accept();
  connection.tell(joinedAt(4, "view"));
  connection.tell(batchAt(5, "first"));
  connection.tell(batchAt(6, "second"));
  follower.stop();
  expect(timer.nextDelay).toBeNull();
  expect(connection.isInUse).toBe(false);
  expect(page.checkNow).toHaveBeenCalledTimes(1);
});
