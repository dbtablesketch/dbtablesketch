// What saves a live diagram, against a connection, a core and a storage that the test plays: opening
// it, the revision it leaves for whoever tags or saves, and who waits for the confirmations (RT-07).
import { expect, test } from "vitest";

import { StorageError } from "#lib/storage/storage-adapter.ts";

import { FakeLiveConnection } from "./fake-live-connection.ts";
import { closeCodes } from "./live-connection.ts";
import { LiveSaving } from "./live-saving.svelte.ts";
import {
  appVersion,
  batchAt,
  FakeCore,
  fakeTimer,
  joinedAt,
  settle,
} from "./live-session-steps.ts";

/** Saving with everything around it played by the test; the diagram is at revision 4. */
function liveSavingWith({ isReadOnly = false, loadProblem = null as StorageError | null } = {}) {
  const core = new FakeCore();
  const connection = new FakeLiveConnection();
  const revisions = new Map<string, number>();
  const liveDiagrams = new Set<string>();
  const told: string[] = [];
  let loadCount = 0;
  const live = new LiveSaving(
    {
      session: { liveCore: () => core.client, whenEditsSettle: async () => {}, isReadOnly },
      storage: {
        load: async (diagramId) => {
          loadCount += 1;
          if (loadProblem !== null) {
            throw loadProblem;
          }
          revisions.set(diagramId, 4);
          return new ArrayBuffer(0);
        },
        revisionOf: (diagramId) => revisions.get(diagramId) ?? null,
        levelOf: () => "edit",
        readLevel: async () => "edit",
        followLive: (diagramId, revision) => void revisions.set(diagramId, revision),
        setLive: (diagramId, isLive) => {
          if (isLive) {
            liveDiagrams.add(diagramId);
          } else {
            liveDiagrams.delete(diagramId);
          }
        },
      },
      appVersion,
      onAdopted: () => told.push("adopted"),
      connection,
      timer: fakeTimer(),
    },
    {
      openBytes: async () => core.replaceDocument(),
      stored: () => told.push("stored"),
      confirmed: () => told.push("confirmed"),
      unavailable: () => told.push("unavailable"),
    },
  );
  return { live, core, connection, revisions, liveDiagrams, told, loadCount: () => loadCount };
}

async function join(connection: FakeLiveConnection, revision = 4): Promise<void> {
  connection.accept();
  connection.tell(joinedAt(revision));
  await settle();
}

/** Whether the promise has an answer by now, and which. */
async function answerNow(promise: Promise<boolean>): Promise<boolean | "waiting"> {
  let answer: boolean | "waiting" = "waiting";
  void promise.then((value) => (answer = value));
  await settle();
  return answer;
}

test("RT-07.1 a change is confirmed when the server has it, with its revision", async () => {
  const { live, core, connection, revisions, liveDiagrams, told } = liveSavingWith();
  expect(live.isInUse).toBe(false);
  await live.open("shop");
  await settle();
  expect(live.isInUse).toBe(true);
  expect([...liveDiagrams]).toEqual(["shop"]);
  expect(await answerNow(live.whenConfirmed())).toBe(true);

  await join(connection);
  core.change("mine");
  const confirmed = live.whenConfirmed();
  expect(await answerNow(confirmed)).toBe("waiting");
  // Somebody else's change confirms nothing.
  connection.tell(batchAt(5, "theirs"));
  expect(await answerNow(confirmed)).toBe("waiting");
  expect(told).toEqual(["stored"]);

  connection.tell(batchAt(6, "mine"));
  expect(await answerNow(confirmed)).toBe(true);
  expect(told).toEqual(["stored", "stored", "confirmed"]);
  expect(revisions.get("shop")).toBe(6);
});

test("who waits is told when the network is lost, and nobody waits without one", async () => {
  const { live, core, connection } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  core.change("mine");
  const confirmed = live.whenConfirmed();
  connection.end();
  expect(await answerNow(confirmed)).toBe(false);
  expect(live.isInUse).toBe(true);
  expect(live.isSending).toBe(false);
  expect(await answerNow(live.whenConfirmed())).toBe(false);
});

test("RT-07.7 without a connection it is not in use, and the revision is the document's", async () => {
  const { live, core, connection, revisions, liveDiagrams, told } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.tell(batchAt(5, "theirs"));
  await settle();
  core.change("mine");
  connection.end(closeCodes.unreadableMessage);
  await settle();
  expect(live.isInUse).toBe(false);
  expect(told).toEqual(["stored", "unavailable"]);
  expect([...liveDiagrams]).toEqual([]);
  expect(revisions.get("shop")).toBe(5);
  // A whole save does not make it live before the next load, and its revision stays at the next change.
  revisions.set("shop", 6);
  live.adopt("shop");
  core.change("after the whole save");
  await settle();
  expect(connection.openedDiagrams).toEqual(["shop"]);
  expect(revisions.get("shop")).toBe(6);
  expect(told).toEqual(["stored", "unavailable"]);
});

test("a diagram that was saved whole is live from then on, without being loaded", async () => {
  const { live, core, connection, revisions, told, loadCount } = liveSavingWith();
  live.adopt("shop");
  expect(live.isInUse).toBe(false);

  revisions.set("shop", 7);
  live.adopt("shop");
  // Asked at once, so a change made right after it waits.
  expect(core.requestTypes).toEqual(["live.start", "live.stop"]);
  expect(told).toEqual(["adopted"]);
  core.change("right after");
  await settle();
  connection.accept();
  expect(connection.sentMessages).toEqual([{ type: "join", revision: 7, app_version: appVersion }]);
  connection.tell(joinedAt(7));
  await settle();
  expect(connection.sentMessages.at(-1)).toMatchObject({ batch_id: "right after" });
  expect(loadCount()).toBe(0);
});

test("a diagram that cannot be loaded, or only looked at, is not live", async () => {
  const missing = new StorageError("not_found", "It is gone");
  const failing = liveSavingWith({ loadProblem: missing });
  await expect(failing.live.open("shop")).rejects.toBe(missing);
  expect(failing.live.isInUse).toBe(false);
  expect([...failing.liveDiagrams]).toEqual([]);

  const newer = liveSavingWith({ isReadOnly: true });
  await newer.live.open("shop");
  await settle();
  expect(newer.live.isInUse).toBe(false);
  expect(newer.connection.openedDiagrams).toEqual([]);
});

test("a draft that is opened again is saved over the revision it was made of", async () => {
  const { live, connection, revisions } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.tell(batchAt(5, "before the draft"));
  await settle();
  live.noteDraft();
  connection.tell(batchAt(6, "after the draft"));
  await settle();
  live.leave();
  expect(revisions.get("shop")).toBe(6);
  live.followDraft();
  expect(revisions.get("shop")).toBe(5);
});
