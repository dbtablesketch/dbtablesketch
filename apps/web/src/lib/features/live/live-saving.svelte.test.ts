// What saves a live diagram, against a connection, a core and a storage that the test plays: opening
// it, the revision it leaves for whoever tags or saves, and who waits for the confirmations (RT-07).
import type { LiveAccess } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import { StorageError } from "#lib/storage/storage-adapter.ts";

import type { RecoveryDraft } from "#lib/storage/recovery-drafts.ts";

import type { Conflict } from "./conflict-notice.ts";
import { FakeLiveConnection } from "./fake-live-connection.ts";
import { keptDraftId } from "./kept-changes.ts";
import { closeCodes } from "./live-connection.ts";
import { LiveSaving } from "./live-saving.svelte.ts";
import { mostRefusedTries } from "./live-session.svelte.ts";
import {
  appVersion,
  batchAt,
  FakeCore,
  fakeTimer,
  joinedAt,
  keptFrom,
  lockAt,
  settle,
  unfinishedCode,
} from "./live-session-steps.ts";
import { longestWaitMilliseconds, quietMilliseconds } from "./picture-turn.ts";
import { longestDelayMilliseconds } from "./reconnect-timer.ts";

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

/** Saving with everything around it played by the test; the diagram is at revision 4. */
function liveSavingWith({
  isReadOnly = false,
  loadProblem = null as StorageError | null,
  level = "edit" as LiveAccess,
  /** The drafts in the browser, by their ids. */
  drafts = new Map<string, RecoveryDraft>(),
} = {}) {
  const core = new FakeCore();
  const connection = new FakeLiveConnection();
  const revisions = new Map<string, number>();
  const liveDiagrams = new Set<string>();
  const told: string[] = [];
  const notices: string[][] = [];
  const lockNotices: string[] = [];
  /** Changes made while the document is written, one each time. */
  const changesWhileWriting: string[] = [];
  const counts = { pictures: 0, unavailableNotices: 0 };
  /** Whether the editor lets the person change the diagram. */
  let mayChange = true;
  const signedIn = { userId: (drafts.size > 0 ? "sara" : null) as string | null };
  const page = new EventTarget();
  let loadCount = 0;
  const timer = fakeTimer();
  const live = new LiveSaving(
    {
      session: {
        liveCore: () => core.client,
        whenEditsSettle: async () => {},
        isOwnChangePending: false,
        isReadOnly,
        // The document is the changes that wait.
        serialize: async () => {
          const document = bytesOf(core.waiting.map(({ batch_id }) => batch_id).join(" "));
          const [late] = changesWhileWriting.splice(0, 1);
          if (late !== undefined) {
            core.change(late);
          }
          return document;
        },
      },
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
        levelOf: () => level,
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
      drafts: {
        read: async (draftId) => drafts.get(draftId) ?? null,
        idsBeginningWith: async (start) => [...drafts.keys()].filter((id) => id.startsWith(start)),
      },
      appVersion,
      onAdopted: () => told.push("adopted"),
      showConflicts: (conflicts: readonly Conflict[]) =>
        notices.push(conflicts.map(({ text }) => text)),
      showLock: (person, isLocked) =>
        void lockNotices.push(`${person} ${isLocked ? "locked" : "unlocked"}`),
      showUnavailable: () => void (counts.unavailableNotices += 1),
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
      timer,
    },
    {
      openBytes: async () => core.replaceDocument(),
      stored: () => told.push("stored"),
      confirmed: () => told.push("confirmed"),
      picturesDue: () => void (counts.pictures += 1),
      keptFound: (draft) => told.push(`found ${draft.diagramId}`),
      keptSettled: (draftId) => told.push(`settled ${draftId}`),
      changedWhileAway: () => told.push("changed while away"),
      appUpdated: () => told.push("app updated"),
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
    lockNotices,
    changesWhileWriting,
    counts,
    timer,
    loadCount: () => loadCount,
    /** The browser says that it is online, and the editor tries at once. */
    goOnline: async () => {
      timer.onlineEvents.dispatchEvent(new Event("online"));
      await settle();
    },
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

/** Every try to connect is refused, as by a proxy that takes no WebSocket. */
async function refuseEveryTry({ connection, timer }: ReturnType<typeof liveSavingWith>) {
  for (let refusedTry = 0; refusedTry < mostRefusedTries; refusedTry += 1) {
    connection.end();
    await settle();
    timer.advance(longestDelayMilliseconds);
    await settle();
  }
}

test("RT-07.7 that there is no live editing is told once, also when the diagram is loaded again", async () => {
  const saving = liveSavingWith();
  const { live, connection, counts, told } = saving;
  for (const loadCount of [1, 2]) {
    await live.open("shop");
    await settle();
    await refuseEveryTry(saving);
    expect(live.isInUse).toBe(false);
    expect(connection.openedDiagrams).toHaveLength(loadCount * mostRefusedTries);
    expect(counts.unavailableNotices).toBe(1);
  }
  expect(told).toEqual(["unavailable", "unavailable"]);

  // After it was live again it is news, and so it is for another diagram.
  await live.open("shop");
  await settle();
  await join(connection);
  connection.end(closeCodes.unreadableMessage);
  await settle();
  expect(counts.unavailableNotices).toBe(2);
  await live.open("blog");
  await settle();
  await refuseEveryTry(saving);
  expect(counts.unavailableNotices).toBe(3);
});

test("RT-07.7 somebody who may only comment is told nothing", async () => {
  const saving = liveSavingWith({ level: "comment" });
  await saving.live.open("shop");
  await settle();
  await refuseEveryTry(saving);
  expect(saving.told).toEqual(["unavailable"]);
  expect(saving.counts.unavailableNotices).toBe(0);
});

test("RT-07.8 alone the pictures go out with each change, and with others 10 seconds after the last", async () => {
  const { live, core, connection, counts, timer } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  core.change("alone");
  connection.tell(batchAt(5, "alone"));
  await settle();
  expect(counts.pictures).toBe(1);
  expect(live.hasPicturesToSend).toBe(false);

  connection.tell(batchAt(6, "theirs"));
  core.change("mine");
  connection.tell(batchAt(7, "mine"));
  await settle();
  expect(live.hasPicturesToSend).toBe(true);
  timer.advance(quietMilliseconds);
  expect(counts.pictures).toBe(2);

  core.change("mine again");
  connection.tell(batchAt(8, "mine again"));
  connection.tell(batchAt(9, "theirs again"));
  await settle();
  timer.advance(longestWaitMilliseconds);
  expect(counts.pictures).toBe(2);

  // Leaving sends them at once.
  core.change("the last");
  connection.tell(batchAt(10, "the last"));
  await settle();
  live.finishPictures();
  live.leave();
  timer.advance(longestWaitMilliseconds);
  expect(counts.pictures).toBe(3);
});

test("RT-07.8 a lost network or a lower level keeps the pictures from being sent", async () => {
  const { live, core, connection, counts, timer } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.tell(batchAt(5, "theirs"));
  core.change("mine");
  connection.tell(batchAt(6, "mine"));
  await settle();
  connection.end();
  await settle();
  timer.advance(quietMilliseconds);
  await settle();
  expect(counts.pictures).toBe(0);
  // Back again, it is still this person's turn.
  await join(connection, 6);
  timer.advance(quietMilliseconds);
  expect(counts.pictures).toBe(1);

  core.change("before the level went");
  connection.tell(batchAt(7, "before the level went"));
  connection.tell({ type: "access", access: "comment" });
  await settle();
  timer.advance(longestWaitMilliseconds);
  expect(counts.pictures).toBe(1);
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
  const { live, core, connection, revisions } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  expect(await live.readKept()).toBeNull();
  connection.tell(batchAt(5, "before the draft"));
  await settle();
  core.change("mine");
  const draft = await live.readKept();
  connection.tell(batchAt(6, "after the draft"));
  await settle();
  live.leave();
  expect(revisions.get("shop")).toBe(6);
  expect(await live.readKept()).toBeUndefined();
  expect(draft).toMatchObject({
    diagramId: "shop/sara",
    kept: { userId: "sara", revision: 5, isSentByItself: false },
  });
  expect(draft!.kept.changes.map(({ message }) => message.batch_id)).toEqual(["mine"]);
  live.followDraft(draft!.kept);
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

test("RT-04.5 after coming back all that was refused is in one list, with name and reason", async () => {
  const { live, core, connection, notices, goOnline } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.end();
  await settle();
  core.change("first");
  core.change("second");
  core.change("third");
  expect(live.isOffline).toBe(true);
  // PF-04.3: no revision of the server's has these.
  expect(live.documentRevision).toBe(null);
  expect(live.waitingCount).toBe(3);

  await goOnline();
  await join(connection);
  const refuse = (batchId: string, message: string) =>
    connection.tell({ type: "refused", batch_id: batchId, code: "conflict", message });
  refuse("first", "One reason");
  connection.tell(batchAt(5, "second", { user_id: "sara", user_name: "Sara" }));
  await settle();
  // Not before the last answer is there.
  expect(live.refusedChanges).toEqual([]);
  refuse("third", "Another reason");
  await settle();
  expect(live.refusedChanges.map(({ text }) => text)).toEqual([
    '"Rename diagram" was not applied: One reason.',
    '"Rename diagram" was not applied: Another reason.',
  ]);
  expect(notices).toEqual([]);
  live.closeRefusedChanges();

  // From then on each is told as it happens.
  core.change("later");
  refuse("later", "Too late");
  await settle();
  expect(live.refusedChanges).toEqual([]);
  expect(notices).toEqual([['"Rename diagram" was not applied: Too late.']]);
});

test("RT-04.6 a diagram that is too far ahead asks, and nothing that waits is sent", async () => {
  const { live, core, connection, told, goOnline } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  connection.end();
  await settle();
  core.change("mine");
  await goOnline();
  connection.accept();
  connection.tell({ type: "reload_needed" });
  await settle();
  expect(told).toEqual(["changed while away"]);
  expect(connection.sentMessages.filter(({ type }) => type === "batch")).toEqual([]);
  expect(core.waiting).toHaveLength(1);
});

test("RT-04.8 after an update the draft is sent by the next page, which then forgets it", async () => {
  const before = liveSavingWith();
  await before.live.open("shop");
  await settle();
  await join(before.connection);
  before.connection.end();
  await settle();
  before.core.change("mine");
  await before.goOnline();
  before.connection.accept();
  before.connection.tell({ type: "reload_needed", app_version: "9.9.9" });
  await settle();
  expect(before.told).toEqual(["app updated"]);
  expect(before.live.isAppUpdated).toBe(true);
  const draft = await before.live.readKept();
  expect(draft?.kept.isSentByItself).toBe(true);
  before.live.leave();

  const drafts = new Map([
    ["shop/sara", { ...draft!, bytes: new ArrayBuffer(0), writtenAt: "2026-12-28T09:30:00.000Z" }],
  ]);
  const { live, connection, told } = liveSavingWith({ drafts });
  await live.open("shop");
  await settle();
  await join(connection);
  expect(connection.sentMessages.at(-1)).toMatchObject({ batch_id: "mine" });
  expect(live.isSendingKept).toBe(true);
  const confirmed = live.whenConfirmed();
  expect(await answerNow(confirmed)).toBe("waiting");
  connection.tell(batchAt(5, "mine", { user_id: "sara", user_name: "Sara" }));
  expect(await answerNow(confirmed)).toBe(true);
  expect(told).toContain("settled shop/sara");
});

test("PG-08.3 what a closed tab left is offered, sent when the person says so, or dropped", async () => {
  const drafts = new Map([
    [
      "shop/sara",
      {
        diagramId: "shop/sara",
        bytes: new ArrayBuffer(0),
        writtenAt: "2026-12-28T09:30:00.000Z",
        kept: keptFrom({ mine: 4 }),
      },
    ],
  ]);
  const { live, connection, told } = liveSavingWith({ drafts });
  await live.open("shop");
  await settle();
  await join(connection);
  expect(told).toEqual(["found shop/sara"]);
  expect(live.waitingCount).toBe(0);
  expect(live.sendKept()).toBe(true);
  expect(live.waitingCount).toBe(1);
  expect(connection.sentMessages.at(-1)).toMatchObject({ batch_id: "mine" });

  const other = liveSavingWith({ drafts });
  await other.live.open("shop");
  await settle();
  await join(other.connection);
  other.live.dropKept();
  expect(other.live.sendKept()).toBe(false);
  expect(other.connection.sentMessages).toHaveLength(1);
});

/** What Sara typed in an earlier page and could not send. */
function draftWithCode(changes: Parameters<typeof keptFrom>[1] = {}, revisions = {}) {
  const kept = keptFrom(revisions, { revision: 4, unsentCode: unfinishedCode, ...changes });
  const draft = {
    diagramId: "shop/sara",
    bytes: new ArrayBuffer(0),
    writtenAt: "2026-12-28T09:30:00.000Z",
    kept,
  };
  return new Map([["shop/sara", draft]]);
}

test("RT-06.2 the draft has typed code that is in no change, with the text it was typed in", async () => {
  const { live, core, connection } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  expect(live.hasUnsentCode).toBe(false);
  expect(await live.readKept()).toBeNull();
  core.typeUnfinishedCode();
  expect(live.hasUnsentCode).toBe(true);
  expect((await live.readKept())?.kept).toMatchObject({ changes: [], unsentCode: unfinishedCode });
});

test("RT-06.2 code of a closed tab is offered, goes back on Restore, and is then forgotten", async () => {
  const { live, connection, told } = liveSavingWith({ drafts: draftWithCode() });
  await live.open("shop");
  await settle();
  await join(connection);
  expect(told).toEqual(["found shop/sara"]);
  expect(live.keptCode).toBeNull();
  // Until it has its place the draft goes on having it.
  expect((await live.readKept())?.kept.unsentCode).toEqual(unfinishedCode);
  expect(live.sendKept()).toBe(true);
  expect(live.keptCode).toEqual(unfinishedCode);
  live.keptCodeDone();
  expect(live.keptCode).toBeNull();
  expect(told).toEqual(["found shop/sara", "settled shop/sara"]);
  expect(await live.readKept()).toBeNull();
});

test("RT-06.2 code goes back once the changes kept beside it are on the server", async () => {
  const { live, connection, told } = liveSavingWith({ drafts: draftWithCode({}, { mine: 4 }) });
  await live.open("shop");
  await settle();
  await join(connection);
  expect(live.sendKept()).toBe(true);
  expect(live.keptCode).toBeNull();
  connection.tell(batchAt(5, "mine", { user_id: "sara", user_name: "Sara" }));
  await settle();
  expect(live.keptCode).toEqual(unfinishedCode);
  // It was asked for once.
  expect(told.filter((event) => event.startsWith("found"))).toHaveLength(1);
});

test("RT-06.2 after an update or a crash code goes back without a question", async () => {
  const { live, told } = liveSavingWith({ drafts: draftWithCode({ isSentByItself: true }) });
  await live.open("shop");
  await settle();
  expect(live.keptCode).toEqual(unfinishedCode);
  expect(told).toEqual([]);
  live.leave();
  expect(live.keptCode).toBeNull();
});

test("RT-06.2 code beside changes that are too old waits for the document of the draft", async () => {
  const { live, connection, told } = liveSavingWith({ drafts: draftWithCode({}, { mine: 4 }) });
  await live.open("shop");
  await settle();
  connection.accept();
  connection.tell({ type: "reload_needed" });
  await settle();
  expect(told).toEqual(["found shop/sara"]);
  expect(live.sendKept()).toBe(false);
  expect(live.keptCode).toBeNull();
});

test("PR-04.4 a change that the server makes for this tab is told with its undo step, once", async () => {
  const { live, core, connection } = liveSavingWith();
  const onCome = vi.fn();
  expect(await live.expectOwn("applied", "Apply proposal Add tags", onCome)).toBe(false);
  await live.open("shop");
  await join(connection);
  expect(await live.expectOwn("applied", "Apply proposal Add tags", onCome)).toBe(true);
  expect([...core.expected]).toEqual([["applied", "Apply proposal Add tags"]]);
  connection.tell(batchAt(5, "theirs"));
  await settle();
  expect(onCome).not.toHaveBeenCalled();
  connection.tell(batchAt(6, "applied"));
  await settle();
  expect(onCome).toHaveBeenCalledExactlyOnceWith(9);
});

test("PR-04.4 a change that the server did not make is not expected any more", async () => {
  const { live, core, connection } = liveSavingWith();
  await live.open("shop");
  await join(connection);
  const onCome = vi.fn();
  await live.expectOwn("applied", "Apply proposal Add tags", onCome);
  await live.expectNoLonger("applied");
  expect(core.expected.size).toBe(0);
  connection.tell(batchAt(5, "applied"));
  await settle();
  expect(onCome).not.toHaveBeenCalled();

  core.failingRequest = "live.expect_own";
  expect(await live.expectOwn("second", "Apply proposal Add tags", onCome)).toBe(false);
});

/** The list of refused changes, and what each copy would be made of. */
function listOf({ live }: ReturnType<typeof liveSavingWith>) {
  return {
    texts: live.refusedChanges.map(({ text }) => text),
    copies: live.lockedOut.map(({ bytes, lateChanges }) => ({
      document: bytes === null ? null : new TextDecoder().decode(bytes),
      lateLabels: lateChanges.map(({ label }) => label),
    })),
  };
}
const refusedByOmar = '"Rename diagram" was not applied: Omar locked this diagram.';

test("DM-12.5 who locked and unlocked the diagram is told, but not in the tab that did it", async () => {
  const { live, connection, lockNotices } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  const ownConnection = "0193b8a0-0000-7000-8000-0000000000c1";
  connection.tell({ ...lockAt(5, true), connection_id: ownConnection });
  await settle();
  expect(lockNotices).toEqual([]);
  connection.tell(lockAt(6, false));
  connection.tell(lockAt(7, true));
  await settle();
  expect(lockNotices).toEqual(["Omar unlocked", "Omar locked"]);
  expect(live.refusedChanges).toEqual([]);
  expect(live.lockedOut).toEqual([]);
});

test("DM-12.6 changes that the lock came before are in the list, with a copy from before the lock", async () => {
  const saving = liveSavingWith();
  const { live, core, connection, notices } = saving;
  await live.open("shop");
  await settle();
  await join(connection);
  core.change("first");
  core.change("second");
  connection.tell(lockAt(5, true));
  await settle();
  expect(listOf(saving)).toEqual({
    texts: [refusedByOmar],
    copies: [{ document: "first second", lateLabels: [] }],
  });
  expect(live.refusedChanges[0]?.lostText).toBe("first\n\nsecond");
  expect(notices).toEqual([]);

  // One that reached the core after the lock is in the same list and the same copy.
  live.noteLockedOut("Move users", []);
  live.noteLockedOut("Move users", []);
  expect(listOf(saving)).toEqual({
    texts: [refusedByOmar, '"Move users" was not applied: Omar locked this diagram.'],
    copies: [{ document: "first second", lateLabels: ["Move users", "Move users"] }],
  });
  live.closeRefusedChanges();
  expect(listOf(saving)).toEqual({ texts: [], copies: [] });

  // The next lock has a document of its own.
  connection.tell(lockAt(6, false));
  await settle();
  core.change("third");
  connection.tell(lockAt(7, true));
  await settle();
  expect(listOf(saving).copies).toEqual([{ document: "third", lateLabels: [] }]);
});

test("DM-12.6 a change made while the document is written before the lock is in the copy too", async () => {
  const saving = liveSavingWith();
  await saving.live.open("shop");
  await settle();
  await join(saving.connection);
  saving.core.change("first");
  saving.changesWhileWriting.push("meanwhile");
  saving.connection.tell(lockAt(5, true));
  await settle();
  expect(saving.live.refusedChanges[0]?.lostText).toBe("first\n\nmeanwhile");
  expect(listOf(saving).copies).toEqual([{ document: "first meanwhile", lateLabels: [] }]);
});

test("DM-12.6 a refusal that comes before the lock itself is in the list too", async () => {
  const saving = liveSavingWith();
  const { live, core, connection } = saving;
  await live.open("shop");
  await settle();
  await join(connection);
  const refuse = (batchId: string) =>
    connection.tell({
      type: "refused",
      batch_id: batchId,
      code: "diagram_locked",
      message: "This diagram is locked.",
    });
  core.change("mine");
  refuse("mine");
  await settle();
  connection.tell(lockAt(5, true));
  await settle();
  expect(listOf(saving)).toEqual({
    texts: ['"Rename diagram" was not applied: This diagram is locked.'],
    copies: [{ document: "mine", lateLabels: [] }],
  });
  live.closeRefusedChanges();

  // The refusal of a change that the lock took away already leaves no old document behind.
  connection.tell(lockAt(6, false));
  refuse("gone already");
  await settle();
  core.change("later");
  connection.tell(lockAt(7, true));
  await settle();
  expect(listOf(saving).copies).toEqual([{ document: "later", lateLabels: [] }]);
});

test("DM-12.6 changes made without a network before the lock was known are in the one list", async () => {
  const saving = liveSavingWith();
  const { live, core, connection, goOnline } = saving;
  await live.open("shop");
  await settle();
  await join(connection);
  connection.end();
  await settle();
  core.change("away");
  await goOnline();
  await join(connection, 5);
  connection.tell(lockAt(5, true));
  await settle();
  expect(listOf(saving)).toEqual({
    texts: [refusedByOmar],
    copies: [{ document: "away", lateLabels: [] }],
  });
});

test("DM-12.6 changes of an earlier page that the lock refuses are copied from their draft", async () => {
  const draftId = keptDraftId("shop", "sara");
  const draft: RecoveryDraft = {
    diagramId: draftId,
    bytes: bytesOf("the draft"),
    writtenAt: "2026-12-28T09:30:00.000Z",
    kept: keptFrom({ earlier: 4 }, { isSentByItself: true }),
  };
  const saving = liveSavingWith({ drafts: new Map([[draftId, draft]]) });
  await saving.live.open("shop");
  await settle();
  await join(saving.connection);
  saving.connection.tell({
    type: "refused",
    batch_id: "earlier",
    code: "diagram_locked",
    message: "This diagram is locked.",
  });
  await settle();
  expect(listOf(saving)).toEqual({
    texts: ['"Rename to earlier" was not applied: This diagram is locked.'],
    copies: [{ document: "the draft", lateLabels: [] }],
  });
});

test("DM-12.6 typed code that was not sent is in the list, and stays in the editor", async () => {
  const { live, core, connection } = liveSavingWith();
  await live.open("shop");
  await settle();
  await join(connection);
  core.typeUnfinishedCode();
  connection.tell(lockAt(5, true));
  await settle();
  expect(live.refusedChanges).toEqual([
    {
      text: "Your code was not applied and stays in the editor: Omar locked this diagram.",
      lostText: "  email varchar(\n",
      isLostTextUnsaid: true,
    },
  ]);
  expect(live.lockedOut).toHaveLength(1);
  expect(live.hasUnsentCode).toBe(true);
});
