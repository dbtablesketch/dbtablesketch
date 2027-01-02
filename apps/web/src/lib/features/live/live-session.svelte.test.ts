// The live session against a connection, a core and a clock that the test plays: joining, sending
// and receiving in order, each way a connection ends, and coming back (RT-04.5, RT-04.6, RT-07.7).
import type {
  LiveDiscussionReadMessage,
  LiveDrawingsMessage,
  LivePeopleMessage,
  LivePosition,
  LiveProposalMessage,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test, vi } from "vitest";

import { StorageError } from "#lib/storage/storage-adapter.ts";

import { closeCodes } from "./live-connection.ts";
import {
  appVersion,
  batchAt,
  changeTooLargeText,
  comeBack,
  joinedAt,
  liveSessionWith,
  settle,
  startLiveSession,
  type StartedLiveSession,
} from "./live-session-steps.ts";
import { fewestCharactersTooLong } from "./sent-batches.ts";

const unreachable = async () => {
  throw new StorageError("offline", "Could not reach the server");
};

const joinMessage = (revision: number) => ({
  type: "join",
  revision,
  app_version: appVersion,
});

/** The ids of the batches that were sent, in order. */
const sentBatchIds = ({ connection }: StartedLiveSession) =>
  connection.sentMessages.flatMap((message) =>
    message.type === "batch" ? [message.batch_id] : [],
  );

/** The connection ends with this code, and the session has done what follows from it. */
async function loseConnection(live: StartedLiveSession, code?: number): Promise<void> {
  live.connection.end(code);
  await settle();
}

describe("joining", () => {
  test("the diagram is loaded and opened, then joined at its revision, then live", async () => {
    const { session, core, connection } = liveSessionWith();
    expect(session.state).toBe("connecting");
    await session.start();
    await settle();
    // Changes wait from the start, and nothing sends them before it has joined.
    expect(core.requestTypes).toEqual(["live.start", "live.stop"]);
    expect(connection.openedDiagrams).toEqual(["shop"]);

    core.change("first");
    connection.accept();
    expect(connection.sentMessages).toEqual([joinMessage(4)]);
    expect(session.state).toBe("connecting");

    connection.tell(joinedAt(4));
    await settle();
    expect(session.state).toBe("live");
    expect(session.access).toBe("edit");
    expect(session.connectionId).toBe("0193b8a0-0000-7000-8000-0000000000c1");
    expect(core.requests.at(-1)).toEqual({
      type: "live.start",
      payload: { revision: 4, access: "edit" },
    });
    expect(connection.sentMessages.slice(1)).toEqual([
      expect.objectContaining({ batch_id: "first" }),
    ]);
  });

  test("a diagram that cannot be loaded at first is told to who starts", async () => {
    const { session, connection } = liveSessionWith({ loadDiagram: unreachable });
    await expect(session.start()).rejects.toThrow("Could not reach the server");
    expect(connection.openedDiagrams).toEqual([]);
  });
});

describe("messages", () => {
  test("changes go out in order, and their confirmations end the waiting", async () => {
    const live = await startLiveSession();
    live.core.change("first");
    live.core.change("second");
    expect(sentBatchIds(live)).toEqual(["first", "second"]);
    expect(live.session.waitingCount).toBe(2);
    expect(live.session.hasWaitingChanges).toBe(true);

    live.connection.tell(batchAt(5, "first"));
    live.connection.tell(batchAt(6, "second"));
    await settle();
    expect(live.session.waitingCount).toBe(0);
    expect(live.session.hasWaitingChanges).toBe(false);
  });

  test("the core gets one message after the other, never two at once", async () => {
    let answerFirst = () => {};
    const live = liveSessionWith();
    const { request } = live.core.client;
    const receivedRevisions: number[] = [];
    live.core.client.request = (async (type: "live.receive", payload: never) => {
      if (type === "live.receive") {
        const { message } = payload as { message: { revision: number } };
        receivedRevisions.push(message.revision);
        if (message.revision === 5) {
          await new Promise<void>((resolve) => (answerFirst = resolve));
        }
      }
      return request(type, payload);
    }) as typeof request;
    await live.session.start();
    await settle();
    live.connection.accept();
    live.connection.tell(joinedAt(6));
    live.connection.tell(batchAt(5, "theirs"));
    live.connection.tell(batchAt(6, "theirs too"));
    await settle();
    expect(receivedRevisions).toEqual([5]);

    answerFirst();
    await settle();
    expect(receivedRevisions).toEqual([5, 6]);
  });

  test("what came of a message is told, with the names of the people met", async () => {
    const { session, core, connection, received } = await startLiveSession();
    connection.tell(batchAt(5, "theirs", { user_id: "ada", user_name: "Ada Lovelace" }));
    connection.tell(batchAt(6, "somebody's"));
    core.change("mine");
    connection.tell({ type: "refused", batch_id: "mine", code: "not_found", message: "Gone" });
    await settle();

    expect(received.map(({ notApplied }) => notApplied.map(({ batch_id }) => batch_id))).toEqual([
      [],
      [],
      ["mine"],
    ]);
    expect(session.nameOf("ada")).toBe("Ada Lovelace");
    expect(session.nameOf("grace")).toBeNull();
    expect(session.nameOf(null)).toBeNull();
  });

  test("a new level reaches the core, and messages of a later version change nothing", async () => {
    const { session, core, connection } = await startLiveSession();
    connection.tell({ type: "people", people: [] } as never);
    // Known, and nothing to the session yet: an open editor goes on.
    connection.tell({
      type: "proposal",
      proposal_id: "0193b8a0-0000-7000-8000-000000000091",
      change: "sent",
      user_name: "Ada Lovelace",
      open_count: 1,
    });
    connection.tell({ type: "access", access: "view" });
    await settle();
    expect(session.access).toBe("view");
    expect(session.state).toBe("live");
    expect(core.requests.at(-1)).toEqual({
      type: "live.start",
      payload: { revision: 4, access: "view" },
    });
  });
});

describe("a level that changes", () => {
  test("RT-04.3 what waits is kept back from the start when the level is lower by then", async () => {
    const live = await startLiveSession();
    const { session, core, connection, toldLevels } = live;
    connection.end();
    core.change("offline");
    await settle();
    await comeBack(live, 5, "view");
    expect(toldLevels).toEqual(["view"]);
    expect(session.state).toBe("live");
    expect(session.isHeld).toBe(true);
    expect(connection.sentMessages.at(-1)).toMatchObject({ type: "join" });

    // The changes of others still come in.
    connection.tell(batchAt(5, "theirs"));
    await settle();
    expect(session.revision).toBe(5);

    connection.tell({ type: "access", access: "admin" });
    await settle();
    expect(session.isHeld).toBe(false);
    expect(connection.sentMessages.at(-1)).toMatchObject({ batch_id: "offline" });
  });

  test("RT-04.3 a refusal for the level takes nothing out and is told to nobody", async () => {
    const { session, core, connection, received, toldLevels } = await startLiveSession();
    core.change("mine");
    connection.tell({ type: "refused", batch_id: "mine", code: "forbidden", message: "No" });
    await settle();
    expect(core.waiting).toHaveLength(1);
    expect(received).toEqual([]);
    expect(session.isHeld).toBe(true);
    // It was raised again meanwhile, and the server says so.
    connection.tell({ type: "access", access: "edit" });
    await settle();
    expect(toldLevels).toEqual(["edit"]);
    expect(connection.sentMessages.slice(-2)).toMatchObject([
      { batch_id: "mine" },
      { batch_id: "mine" },
    ]);
  });

  test("a level that is the same after joining is no news", async () => {
    const live = await startLiveSession();
    live.connection.end();
    await settle();
    await comeBack(live);
    expect(live.toldLevels).toEqual([]);
    expect(live.session.userId).toBe("sara");
  });
});

describe("a lost connection", () => {
  test("RT-04.5 it is opened again after 1 second, doubling to 30", async () => {
    const live = await startLiveSession({ readLevel: unreachable });
    await loseConnection(live);
    expect(live.session.state).toBe("offline");
    expect(live.core.requestTypes.at(-1)).toBe("live.stop");

    for (const seconds of [1, 2, 4, 8, 16, 30, 30]) {
      const count = live.connection.openedDiagrams.length;
      expect(live.timer.nextDelay).toBe(seconds * 1000);
      live.timer.advance(seconds * 1000 - 1);
      await settle();
      expect(live.connection.openedDiagrams).toHaveLength(count);
      live.timer.advance(1);
      await settle();
      expect(live.connection.openedDiagrams).toHaveLength(count + 1);
      await loseConnection(live);
      expect(live.session.state).toBe("offline");
    }

    await comeBack(live);
    expect(live.session.state).toBe("live");
    await loseConnection(live);
    expect(live.timer.nextDelay).toBe(1000);
  });

  test("RT-04.5 it is opened at once when the browser says it is online", async () => {
    const live = await startLiveSession({ readLevel: unreachable });
    await loseConnection(live);
    live.timer.advance(1000);
    await settle();
    await loseConnection(live);
    expect(live.timer.nextDelay).toBe(2000);

    live.timer.onlineEvents.dispatchEvent(new Event("online"));
    await settle();
    expect(live.connection.openedDiagrams).toHaveLength(3);
    expect(live.timer.nextDelay).toBeNull();

    // This try began before the network was there again.
    live.timer.onlineEvents.dispatchEvent(new Event("online"));
    await loseConnection(live);
    expect(live.connection.openedDiagrams).toHaveLength(4);
    await loseConnection(live);
    expect(live.timer.nextDelay).toBe(1000);
  });

  test("RT-04.5 what waited is sent again under its id, behind the last revision", async () => {
    const live = await startLiveSession();
    live.connection.tell(batchAt(5, "theirs"));
    await settle();
    live.core.change("sent, not answered");
    await loseConnection(live);
    live.core.change("made offline");
    expect(live.session.waitingCount).toBe(2);
    expect(sentBatchIds(live)).toEqual(["sent, not answered"]);

    await comeBack(live, 6);
    expect(live.connection.sentMessages.filter(({ type }) => type === "join")).toEqual([
      joinMessage(4),
      joinMessage(5),
    ]);
    expect(sentBatchIds(live)).toEqual([
      "sent, not answered",
      "sent, not answered",
      "made offline",
    ]);
  });

  test.each([closeCodes.serverStops, closeCodes.serverFailure, closeCodes.tooSlow])(
    "after %i it is opened again",
    async (code) => {
      const live = await startLiveSession();
      await loseConnection(live, code);
      expect(live.session.state).toBe("offline");
      expect(live.timer.nextDelay).toBe(1000);
      await comeBack(live);
      expect(live.session.state).toBe("live");
      expect(live.server.loadCount).toBe(1);
    },
  );

  test("a change that ends the connection each time is sent less and less often", async () => {
    const live = await startLiveSession();
    live.core.change("fails on the server");
    for (const seconds of [1, 2, 4]) {
      await loseConnection(live, closeCodes.serverFailure);
      expect(live.timer.nextDelay).toBe(seconds * 1000);
      await comeBack(live);
    }
  });

  test.each([
    [closeCodes.signedOut, "signed_out"],
    [closeCodes.diagramMissing, "diagram_missing"],
  ] as const)("after %i it stays closed as %s, and what waits stays", async (code, reason) => {
    const live = await startLiveSession();
    live.core.change("mine");
    await loseConnection(live, code);
    expect(live.session.state).toBe("ended");
    expect(live.session.endReason).toBe(reason);
    expect(live.session.waitingCount).toBe(1);
    expect(live.timer.nextDelay).toBeNull();
    live.timer.onlineEvents.dispatchEvent(new Event("online"));
    await settle();
    expect(live.connection.openedDiagrams).toHaveLength(1);

    live.session.connectAgain();
    await comeBack(live);
    expect(live.session.state).toBe("live");
    expect(live.session.endReason).toBeNull();
    expect(sentBatchIds(live)).toEqual(["mine", "mine"]);
  });

  test("after 1008 nothing is tried again, since the same message would come", async () => {
    const live = await startLiveSession();
    await loseConnection(live, closeCodes.unreadableMessage);
    expect(live.session.state).toBe("unavailable");
    expect(live.timer.nextDelay).toBeNull();
  });
});

describe("a change that is too long for the server", () => {
  const longName = "a".repeat(fewestCharactersTooLong);

  test("after 1009 it is taken out and told, and the others are sent again", async () => {
    const live = await startLiveSession();
    live.core.change("small");
    live.core.change("long", longName);
    await loseConnection(live, closeCodes.messageTooLarge);
    expect(live.received).toEqual([
      {
        message: {
          type: "refused",
          batch_id: "long",
          code: "diagram_too_large",
          message: changeTooLargeText,
        },
        notApplied: [expect.objectContaining({ batch_id: "long", code: "diagram_too_large" })],
        isOwn: false,
        replaced: [],
      },
    ]);

    await comeBack(live);
    expect(live.session.state).toBe("live");
    expect(sentBatchIds(live)).toEqual(["small", "long", "small"]);
  });

  test("a network that is lost each time it is sent ends it after three times", async () => {
    const live = await startLiveSession();
    live.core.change("long", longName);
    await loseConnection(live);
    await comeBack(live);
    await loseConnection(live);
    await comeBack(live);
    expect(live.received).toEqual([]);
    await loseConnection(live);
    expect(live.received).toHaveLength(1);
    await comeBack(live);
    expect(sentBatchIds(live)).toEqual(["long", "long", "long"]);
  });

  test("a small change is sent again however often the network is lost", async () => {
    const live = await startLiveSession();
    live.core.change("small");
    for (let loss = 0; loss < 5; loss += 1) {
      await loseConnection(live);
      await comeBack(live);
    }
    expect(live.received).toEqual([]);
    expect(live.session.waitingCount).toBe(1);
  });

  test("a refusal with diagram_too_large is not sent again", async () => {
    const live = await startLiveSession();
    live.core.change("mine");
    live.connection.tell({
      type: "refused",
      batch_id: "mine",
      code: "diagram_too_large",
      message: "Too large",
    });
    await settle();
    await loseConnection(live);
    await comeBack(live);
    expect(sentBatchIds(live)).toEqual(["mine"]);
  });
});

describe("a diagram that has to be loaded again", () => {
  test("RT-04.6 without waiting changes it is loaded and joined again by itself", async () => {
    const live = await startLiveSession();
    live.server.revision = 9;
    live.connection.tell({ type: "reload_needed" });
    // On its way when the server told so.
    live.connection.tell(batchAt(5, "late"));
    await settle();
    expect(live.session.state).toBe("connecting");
    expect(live.server.loadCount).toBe(2);
    expect(live.received).toEqual([]);

    live.connection.accept();
    live.connection.tell(joinedAt(9));
    await settle();
    expect(live.connection.sentMessages.at(-1)).toEqual(joinMessage(9));
    expect(live.session.state).toBe("live");
  });

  test("a message in the middle of the reload changes nothing", async () => {
    let answerLoad = () => {};
    let loadCount = 0;
    const live = await startLiveSession({
      loadDiagram: async () => {
        loadCount += 1;
        if (loadCount > 1) {
          await new Promise<void>((resolve) => (answerLoad = resolve));
        }
        return { revision: loadCount === 1 ? 4 : 9, access: "edit", open: async () => {} };
      },
    });
    const { openedDiagrams } = live.connection;
    live.core.failingRequest = "live.receive";
    // The core cannot follow the first one, and the server goes on sending.
    live.connection.tell(batchAt(5, "cannot be followed"));
    live.connection.tell(batchAt(6, "behind it"));
    await settle();
    expect(loadCount).toBe(2);
    expect(live.connection.isInUse).toBe(false);
    live.timer.onlineEvents.dispatchEvent(new Event("online"));
    await settle();
    expect(openedDiagrams).toHaveLength(1);

    answerLoad();
    await settle();
    expect(openedDiagrams).toHaveLength(2);
    live.connection.accept();
    live.connection.tell(joinedAt(9));
    live.connection.tell(batchAt(10, "after it"));
    await settle();
    expect(live.session.state).toBe("live");
    expect(live.received.map(({ message }) => message.batch_id)).toEqual(["after it"]);
  });

  test("RT-04.6 with waiting changes nothing is sent or loaded until the person chooses", async () => {
    for (const makeChange of [
      (core: StartedLiveSession["core"]) => core.change("mine"),
      (core: StartedLiveSession["core"]) => core.typeUnfinishedCode(),
    ]) {
      const live = await startLiveSession();
      await loseConnection(live);
      makeChange(live.core);
      await comeBackToReloadNeeded(live);
      expect(live.session.state).toBe("ended");
      expect(live.session.endReason).toBe("diagram_changed");
      expect(live.session.hasWaitingChanges).toBe(true);
      expect(sentBatchIds(live)).toEqual([]);
      expect(live.server.loadCount).toBe(1);

      live.session.loadAgain();
      await comeBack(live);
      expect(live.server.loadCount).toBe(2);
      expect(live.session.state).toBe("live");
      expect(live.session.hasWaitingChanges).toBe(false);
    }
  });

  for (const [when, makeChange] of [
    ["while it is loaded", (core: StartedLiveSession["core"]) => core.change("meanwhile")],
    [
      "just before it is opened",
      (core: StartedLiveSession["core"]) => (core.changeOnItsWay = "meanwhile"),
    ],
  ] as const) {
    test(`a change made ${when} is not dropped`, async () => {
      let answerLoad = () => {};
      let openCount = 0;
      let loadCount = 0;
      const live = await startLiveSession({
        loadDiagram: async () => {
          loadCount += 1;
          if (loadCount > 1) {
            await new Promise<void>((resolve) => (answerLoad = resolve));
          }
          return { revision: 4, access: "edit", open: async () => void (openCount += 1) };
        },
      });
      live.connection.tell({ type: "reload_needed" });
      await settle();
      makeChange(live.core);
      answerLoad();
      await settle();
      expect(openCount).toBe(1);
      expect(live.session.endReason).toBe("diagram_changed");
      expect(live.session.waitingCount).toBe(1);
    });
  }

  test("nothing is waited for between the opening and the start of the waiting", async () => {
    const requestsAtOpening: number[] = [];
    let answerOpening = () => {};
    const opening = new Promise<void>((resolve) => (answerOpening = resolve));
    const { session, core } = liveSessionWith({
      loadDiagram: async () => ({
        revision: 4,
        access: "edit",
        open: () => {
          requestsAtOpening.push(core.requests.length);
          return opening;
        },
      }),
    });
    const starting = session.start();
    await settle();
    expect(requestsAtOpening).toEqual([0]);
    expect(core.requestTypes).toEqual(["live.start", "live.stop"]);
    // Changed behind the opening, so it is one of the new document.
    core.change("in the new document");
    answerOpening();
    await starting;
    expect(session.waitingCount).toBe(1);
  });

  test("a server that asks for it again and again is asked less and less often", async () => {
    const live = await startLiveSession();
    live.connection.tell({ type: "reload_needed" });
    await settle();
    live.connection.accept();
    live.connection.tell({ type: "reload_needed" });
    await settle();
    expect(live.server.loadCount).toBe(2);
    expect(live.timer.nextDelay).toBe(2000);
  });

  test("a load without a network is tried again", async () => {
    let isReachable = true;
    const live = await startLiveSession({
      loadDiagram: async () =>
        isReachable ? { revision: 4, access: "edit", open: async () => {} } : unreachable(),
    });
    isReachable = false;
    live.connection.tell({ type: "reload_needed" });
    await settle();
    expect(live.session.state).toBe("offline");
    isReachable = true;
    await comeBack(live);
    expect(live.session.state).toBe("live");
  });

  test("another version of the app on the server ends it, and nothing joins again", async () => {
    const live = await startLiveSession();
    await loseConnection(live);
    live.core.change("mine");
    await comeBackToReloadNeeded(live, "0.3.1");
    expect(live.session.state).toBe("ended");
    expect(live.session.endReason).toBe("app_updated");
    expect(live.session.waitingCount).toBe(1);
    expect(live.server.loadCount).toBe(1);
    expect(live.timer.nextDelay).toBeNull();
    expect(live.connection.isInUse).toBe(false);
  });
});

/** The next try is due, and the server answers its `join` with `reload_needed`. */
async function comeBackToReloadNeeded(live: StartedLiveSession, version?: string): Promise<void> {
  live.timer.advance(live.timer.nextDelay ?? 0);
  await settle();
  live.connection.accept();
  live.connection.tell({
    type: "reload_needed",
    ...(version === undefined ? {} : { app_version: version }),
  });
  await settle();
}

describe("a connection that cannot be opened", () => {
  test("RT-07.7 three tries while the API answers mean that there is none", async () => {
    const live = liveSessionWith();
    await live.session.start();
    await settle();
    for (const isOpenedFirst of [false, true]) {
      if (isOpenedFirst) {
        // A proxy that lets the handshake through and nothing after it.
        live.connection.accept();
      }
      live.connection.end();
      await settle();
      expect(live.session.state).toBe("connecting");
      live.timer.advance(live.timer.nextDelay ?? 0);
      await settle();
    }
    live.connection.end();
    await settle();
    expect(live.session.state).toBe("unavailable");
    expect(live.connection.openedDiagrams).toHaveLength(3);
    expect(live.timer.nextDelay).toBeNull();
    live.core.change("saved in another way");
    expect(live.connection.sentMessages).toEqual([joinMessage(4)]);
  });

  test("tries without an answer of the API do not count", async () => {
    const answers = [true, true, false, true, true];
    const live = liveSessionWith({
      readLevel: async () => (answers.shift() ? "edit" : unreachable()),
    });
    await live.session.start();
    await settle();
    const states: string[] = [];
    for (let tryNumber = 0; tryNumber < 5; tryNumber += 1) {
      live.connection.end();
      await settle();
      states.push(live.session.state);
      live.timer.advance(live.timer.nextDelay ?? 0);
      await settle();
    }
    expect(states).toEqual(["connecting", "connecting", "offline", "offline", "offline"]);
  });

  test.each([
    [new StorageError("not_found", "Gone"), "diagram_missing"],
    [new StorageError("failed", "Sign in", { serverCode: "unauthenticated" }), "signed_out"],
  ] as const)("the API says why: %s", async (error, reason) => {
    const live = liveSessionWith({
      readLevel: async () => {
        throw error;
      },
    });
    await live.session.start();
    await settle();
    live.connection.end();
    await settle();
    expect(live.session.endReason).toBe(reason);
  });
});

describe("closing", () => {
  test("a closed session sends, tries and tells nothing more", async () => {
    const live = await startLiveSession();
    live.connection.tell(batchAt(5, "theirs"));
    live.session.close();
    live.core.change("mine");
    live.timer.onlineEvents.dispatchEvent(new Event("online"));
    await settle();
    expect(live.connection.isInUse).toBe(false);
    expect(live.timer.nextDelay).toBeNull();
    expect(sentBatchIds(live)).toEqual([]);
    expect(live.received).toEqual([]);
  });
});

test("RT-06.2 what is typed while the diagram is loaded again is counted before it is opened", async () => {
  let isTyped = false;
  const live = await startLiveSession({
    typing: {
      whenSettled: async () => {
        if (isTyped) {
          isTyped = false;
          live.core.typeUnfinishedCode();
        }
      },
      isSettled: () => !isTyped,
    },
  });
  live.connection.tell({ type: "reload_needed" });
  isTyped = true;
  await settle();
  live.timer.advance(live.timer.nextDelay ?? 0);
  await settle();
  expect(live.server.loadCount).toBe(2);
  expect(live.session.state).toBe("ended");
  expect(live.session.endReason).toBe("diagram_changed");
  expect(live.core.unsentCode).not.toBeNull();
});

test("RT-06.4 code that is refused after being sent again says who was the reason the first time", async () => {
  const { core, connection } = await startLiveSession();
  core.change("mine");
  const object = { kind: "table", id: "products", name: "products", change: "deleted" };
  const refusal = { type: "refused", batch_id: "mine", code: "code_conflict" } as const;
  connection.tell({
    ...refusal,
    message: "The code was typed in a text that the server does not have",
    details: { can_be_sent_again: true, diagnostics: [], object, user_id: "omar" },
  });
  const diagnostics = [{ from: 1, to: 2, severity: "error", message: "There is no table." }];
  const again = { ...refusal, message: "The code has errors", details: { diagnostics } };
  connection.tell(again);
  // Said once: later code of the same kind is nobody's doing.
  connection.tell(again);
  await settle();
  const readRefusals = core.requests
    .filter(({ type }) => type === "live.receive")
    .map(({ payload }) => (payload as { message: { details: unknown } }).message.details);
  expect(readRefusals).toEqual([
    { can_be_sent_again: true, diagnostics: [], object, user_id: "omar" },
    { diagnostics, object, user_id: "omar" },
    { diagnostics },
  ]);
});

describe("RT-02 who is here", () => {
  const nobodyNew: LivePeopleMessage = { type: "presence", people: [], left: [] };
  const position: LivePosition = {
    cursor: { x: 1, y: 2 },
    selection: ["users"],
    code_selection: null,
    code_revision: null,
    view: null,
    place: "canvas",
    is_presenting: false,
    following: null,
  };
  /** What a session told of who is here: the types of the messages, and null for a lost connection. */
  function followedPeople() {
    const told: (string | null)[] = [];
    return {
      told,
      onPeople: (message: { type: string } | null) => told.push(message?.type ?? null),
    };
  }

  test("is told without waiting for the core, and ends with the connection", async () => {
    const { told, onPeople } = followedPeople();
    const live = await startLiveSession({ onPeople: (message) => void onPeople(message) });
    const requestCount = live.core.requests.length;
    live.connection.tell(nobodyNew);
    // At once: nothing was awaited since.
    expect(told).toEqual(["joined", "presence"]);
    await loseConnection(live);
    expect(told).toEqual(["joined", "presence", null]);
    expect(live.core.requests.slice(requestCount).map(({ type }) => type)).toEqual(["live.stop"]);
    await comeBack(live);
    expect(told).toEqual(["joined", "presence", null, "joined"]);
    live.session.close();
    expect(told.at(-1)).toBeNull();
  });

  test("a message before joining is not told", async () => {
    const { told, onPeople } = followedPeople();
    const live = liveSessionWith({ onPeople: (message) => void onPeople(message) });
    await live.session.start();
    await settle();
    live.connection.accept();
    live.connection.tell(nobodyNew);
    expect(told).toEqual([]);
  });

  test("a position is sent only over a connection that has joined", async () => {
    const live = liveSessionWith();
    await live.session.start();
    await settle();
    live.connection.accept();
    live.session.sendPosition(position);
    expect(live.connection.sentMessages).toEqual([joinMessage(4)]);
    live.connection.tell(joinedAt(4));
    live.session.sendPosition(position);
    expect(live.connection.sentMessages).toEqual([
      joinMessage(4),
      { type: "presence", ...position },
    ]);
  });
});

describe("RT-09 what is drawn while presenting", () => {
  const isOn = { kind: "sharing", is_on: true } as const;
  const drawings: LiveDrawingsMessage = { type: "drawings", is_first: true, people: [], left: [] };

  test("is told at once and never to the core, only over a connection that has joined", async () => {
    const told: string[] = [];
    const live = liveSessionWith({ onDrawings: (message) => void told.push(message.type) });
    await live.session.start();
    await settle();
    live.connection.accept();
    live.connection.tell(drawings);
    expect(told).toEqual([]);
    live.connection.tell(joinedAt(4));
    await settle();
    const requestCount = live.core.requests.length;
    live.connection.tell(drawings);
    live.connection.tell({ type: "drawing_refused", code: "too_much_drawn", stroke_ids: ["a"] });
    expect(told).toEqual(["drawings", "drawing_refused"]);
    await settle();
    expect(live.core.requests).toHaveLength(requestCount);
  });

  test("is sent once the network has taken what was sent before", async () => {
    const live = liveSessionWith();
    await live.session.start();
    await settle();
    live.connection.accept();
    expect(live.session.sendDrawing({ at: 0, steps: [isOn] })).toBe(false);
    live.connection.tell(joinedAt(4));
    live.connection.isBehind = true;
    expect(live.session.sendDrawing({ at: 0, steps: [isOn] })).toBe(false);
    expect(live.connection.sentMessages).toEqual([joinMessage(4)]);
    live.connection.isBehind = false;
    expect(live.session.sendDrawing({ at: 0, steps: [isOn] })).toBe(true);
    expect(live.connection.sentMessages.at(-1)).toEqual({ type: "drawing", at: 0, steps: [isOn] });
  });
});

describe("PR-02.2 what happens to a proposal", () => {
  const sent: LiveProposalMessage = {
    type: "proposal",
    proposal_id: "proposal",
    change: "sent",
    user_name: "Raihan",
    open_count: 1,
  };

  test("is told at once, never to the core, and ends with the connection", async () => {
    const told: (string | null)[] = [];
    const live = await startLiveSession({
      onProposals: (message) => void told.push(message?.type ?? null),
    });
    const requestCount = live.core.requests.length;
    live.connection.tell(sent);
    expect(told).toEqual(["joined", "proposal"]);
    await loseConnection(live);
    expect(told.at(-1)).toBeNull();
    expect(live.core.requests.slice(requestCount).map(({ type }) => type)).toEqual(["live.stop"]);
    await comeBack(live);
    expect(told.at(-1)).toBe("joined");
  });
});

describe("RT-03 what happens in the discussions", () => {
  const read: LiveDiscussionReadMessage = {
    type: "discussion_read",
    thread_id: null,
    last_read_number: null,
  };

  test("is told at once, never to the core, and ends with the connection", async () => {
    const told: (string | null)[] = [];
    const live = await startLiveSession({
      onDiscussions: (message) => void told.push(message?.type ?? null),
    });
    const requestCount = live.core.requests.length;
    live.connection.tell({ type: "discussion_count", discussion_count: 3 });
    live.connection.tell(read);
    expect(told).toEqual(["joined", "discussion_count", "discussion_read"]);
    await loseConnection(live);
    expect(told.at(-1)).toBeNull();
    expect(live.core.requests.slice(requestCount).map(({ type }) => type)).toEqual(["live.stop"]);
    await comeBack(live);
    expect(told.at(-1)).toBe("joined");
  });

  test("a message before joining is not told", async () => {
    const onDiscussions = vi.fn();
    const live = liveSessionWith({ onDiscussions });
    await live.session.start();
    await settle();
    live.connection.accept();
    live.connection.tell(read);
    expect(onDiscussions).not.toHaveBeenCalled();
  });
});
