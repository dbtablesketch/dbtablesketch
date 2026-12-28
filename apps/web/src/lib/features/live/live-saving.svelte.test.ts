// What saves a live diagram, against a connection, a core and a storage that the test plays: opening
// it, the revision it leaves for whoever tags or saves, and who waits for the confirmations (RT-07).
import { expect, test } from "vitest";

import { StorageError } from "#lib/storage/storage-adapter.ts";

import type { Conflict } from "./conflict-notice.ts";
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
  const notices: string[][] = [];
  /** Whether the editor lets the person change the diagram. */
  let mayChange = true;
  const signedIn = { userId: null as string | null };
  const page = new EventTarget();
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
        setLevel: (_diagramId, level) => void told.push(`level ${level}`),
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
      showConflicts: (conflicts: readonly Conflict[]) =>
        notices.push(conflicts.map(({ text }) => text)),
      access: {
        mayChange: () => mayChange,
        endAccess: (endedAccess) => {
          mayChange = false;
          told.push(endedAccess);
        },
        regainAccess: () => {
          mayChange = true;
          told.push("regained");
        },
        showLevel: () => told.push("shown"),
        readAccess: async () => void told.push("read"),
        readUserId: async () => signedIn.userId,
        returnEvents: [{ target: page, type: "focus" }],
      },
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
  return {
    live,
    core,
    connection,
    revisions,
    liveDiagrams,
    told,
    notices,
    loadCount: () => loadCount,
    /** The person comes back to the tab, with this account signed in by now. */
    comeBackAs: async (userId: string | null) => {
      signedIn.userId = userId;
      page.dispatchEvent(new Event("focus"));
      await settle();
    },
  };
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

const omarsName = {
  user_id: "omar",
  object: { kind: "diagram", name: "Book shop" },
  field: "name",
  before: "Corner shop",
  after: "Book shop",
};

test("RT-01.4 both are told of a value that was replaced, once for a message", async () => {
  const { live, core, connection, notices } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  core.change("mine");
  connection.tell(batchAt(5, "theirs", { user_id: "omar", user_name: "Omar" }));
  await settle();
  expect(notices).toEqual([]);
  expect(live.nameOf("omar")).toBe("Omar");

  core.nextReplaced = [omarsName];
  connection.tell(batchAt(6, "mine", { user_id: "sara", user_name: "Sara" }));
  await settle();
  expect(notices).toEqual([
    [
      "Omar set the name of the diagram to Corner shop at the same moment. Yours, Book shop, took its place.",
    ],
  ]);

  // Now the other way round, and what a third person had set is not hers to know.
  core.nextReplaced = [
    { ...omarsName, user_id: "sara", before: "Book shop", after: "Store" },
    { ...omarsName, user_id: "lea", before: "Kiosk", after: "Store" },
  ];
  connection.tell(batchAt(7, "theirs again", { user_id: "omar", user_name: "Omar" }));
  await settle();
  expect(notices.slice(1)).toEqual([
    ["Omar set the name of the diagram to Store at the same moment. Yours was Book shop."],
  ]);
});

test("RT-01.5 a refused change is told once, also when the refusal comes twice", async () => {
  const { live, core, connection, notices } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  core.change("mine");
  const refusal = {
    type: "refused",
    batch_id: "mine",
    code: "conflict",
    message: "Another change came first",
  } as const;
  connection.tell(refusal);
  connection.tell(refusal);
  await settle();
  expect(notices).toEqual([['"Rename diagram" was not applied: Another change came first.']]);
});

test("RT-04.3 a lower level keeps what waits on the screen, and edit sends it", async () => {
  const { live, core, connection, told } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  expect(told).toEqual([]);

  // On its way when the level went, so the server refuses it.
  core.change("mine");
  const confirmed = live.whenConfirmed();
  connection.tell({ type: "refused", batch_id: "mine", code: "forbidden", message: "No" });
  connection.tell({ type: "access", access: "view" });
  expect(await answerNow(confirmed)).toBe(false);
  expect(told).toEqual(["level view", "lowered"]);
  expect(core.waiting).toHaveLength(1);
  expect(live.isSending).toBe(false);

  connection.tell({ type: "access", access: "comment" });
  await settle();
  expect(told.slice(2)).toEqual(["level comment", "shown", "read"]);

  const sentBefore = connection.sentMessages.length;
  connection.tell({ type: "access", access: "edit" });
  await settle();
  expect(told.slice(5)).toEqual(["level edit", "regained", "shown", "read"]);
  expect(connection.sentMessages.slice(sentBefore)).toMatchObject([{ batch_id: "mine" }]);
  connection.tell(batchAt(5, "mine"));
  expect(await answerNow(live.whenConfirmed())).toBe(true);
});

test("RT-04.3 4404 says whether the diagram was deleted or the access is gone", async () => {
  for (const [text, expected] of [
    ["", "gone"],
    ["deleted", "deleted"],
  ] as const) {
    const { live, core, connection, told } = liveSavingWith();
    await live.open("shop");
    await settle();
    await join(connection);
    core.change("mine");
    connection.end(closeCodes.diagramMissing, text);
    await settle();
    expect(told).toEqual([expected]);
    expect(core.waiting).toHaveLength(1);
    expect(live.isSignedOut).toBe(false);
  }
});

test("RT-04.4 signed out, the same account goes on and another one is asked", async () => {
  const { live, core, connection, comeBackAs } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.end(closeCodes.signedOut);
  core.change("while signed out");
  await settle();
  expect(live.signedOut).toBe("signed_out");
  expect(live.isSignedOut).toBe(true);
  expect(live.isSending).toBe(false);

  await comeBackAs(null);
  expect(live.signedOut).toBe("signed_out");
  await comeBackAs("omar");
  expect(live.signedOut).toBe("other_account");
  expect(connection.openedDiagrams).toHaveLength(1);

  await comeBackAs("sara");
  expect(live.signedOut).toBe(null);
  await join(connection);
  expect(connection.sentMessages.at(-1)).toMatchObject({ batch_id: "while signed out" });

  // Signed out again, it is said again, and nobody is asked after the diagram is left.
  connection.end(closeCodes.signedOut);
  await settle();
  expect(live.signedOut).toBe("signed_out");
  live.leave();
  await comeBackAs("sara");
  expect(live.signedOut).toBe(null);
  expect(connection.openedDiagrams).toHaveLength(2);
});
