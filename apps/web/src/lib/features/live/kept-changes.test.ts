// The changes of an earlier page (RT-04.5, RT-04.8), against a connection and a core that the test
// plays: the server says first which of them it has, and only the others are sent.
import type { LiveServerMessage } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { closeCodes } from "./live-connection.ts";
import { keptNotApplied } from "./kept-changes.ts";
import {
  appVersion,
  batchAt,
  comeBack,
  joinedAt,
  keptFrom,
  liveSessionWith,
  settle,
} from "./live-session-steps.ts";
import type { KeptOutcome } from "./live-session.svelte.ts";
import type { KeptChanges } from "#lib/storage/recovery-drafts.ts";

/** A session at revision 4 that took these changes along and has not joined. */
async function startWithKept(kept: KeptChanges) {
  const outcomes: KeptOutcome[] = [];
  const live = liveSessionWith({ onKept: (outcome) => outcomes.push(outcome) });
  live.session.keep(kept);
  await live.session.start();
  await settle();
  live.connection.accept();
  const tell = async (...messages: LiveServerMessage[]) => {
    for (const message of messages) {
      live.connection.tell(message);
    }
    await settle();
  };
  const sentBatchIds = () =>
    live.connection.sentMessages.flatMap((message) =>
      message.type === "batch" ? [message.batch_id] : [],
    );
  return { ...live, outcomes, tell, sentBatchIds };
}

test("RT-04.8 the server says which it has, and the person is asked about the others only", async () => {
  const { session, connection, core, received, outcomes, tell, sentBatchIds } = await startWithKept(
    keptFrom({ stored: 2, lost: 3 }),
  );
  expect(connection.sentMessages).toEqual([{ type: "join", revision: 2, app_version: appVersion }]);
  await tell(joinedAt(5));
  // The document has these two, so the core hears nothing of them.
  await tell(batchAt(3, "stored"), batchAt(4, "somebody's"));
  expect(received).toEqual([]);
  expect(core.requestTypes).not.toContain("live.receive");
  expect(outcomes).toEqual([]);
  await tell(batchAt(5, "theirs"));
  expect(received).toHaveLength(1);
  expect(session.revision).toBe(5);
  expect(outcomes).toEqual(["found"]);
  expect(sentBatchIds()).toEqual([]);
  expect(session.keptWaitingCount).toBe(0);

  session.sendKept();
  session.sendKept();
  expect(sentBatchIds()).toEqual(["lost"]);
  expect(session.keptWaitingCount).toBe(1);
  await tell(batchAt(6, "lost"));
  expect(session.keptWaitingCount).toBe(0);
  expect(outcomes).toEqual(["found", "settled"]);
  expect(received).toHaveLength(2);
});

test("RT-04.8 when the server has them all nobody is asked", async () => {
  const { outcomes, tell, sentBatchIds } = await startWithKept(keptFrom({ first: 2, second: 2 }));
  await tell(joinedAt(4), batchAt(3, "first"), batchAt(4, "second"));
  expect(outcomes).toEqual(["settled"]);
  expect(sentBatchIds()).toEqual([]);
});

test("RT-04.8 after an update they are sent by themselves, again after a lost connection", async () => {
  const live = await startWithKept(keptFrom({ first: 4, second: 4 }, { isSentByItself: true }));
  const { session, connection, outcomes, tell, sentBatchIds } = live;
  await tell(joinedAt(4));
  expect(sentBatchIds()).toEqual(["first", "second"]);
  await tell(batchAt(5, "first"));
  connection.end();
  await settle();
  await comeBack(live, 5);
  expect(connection.sentMessages.findLast(({ type }) => type === "join")).toMatchObject({
    revision: 5,
  });
  expect(sentBatchIds()).toEqual(["first", "second", "second"]);
  await tell(batchAt(6, "second"));
  expect(outcomes).toEqual(["settled"]);
  expect(session.keptWaitingCount).toBe(0);
});

test("RT-04.5 a kept change that is refused is told with its name and what was written", async () => {
  const kept = keptFrom({ mine: 4 }, { isSentByItself: true });
  kept.changes[0]!.written_text = "Every address";
  const { core, received, outcomes, tell } = await startWithKept(kept);
  await tell(joinedAt(4));
  await tell({ type: "refused", batch_id: "mine", code: "not_found", message: "No table" });
  expect(received.map(({ notApplied }) => notApplied)).toEqual([
    [
      {
        batch_id: "mine",
        label: "Rename to mine",
        code: "not_found",
        message: "No table",
        written_text: "Every address",
      },
    ],
  ]);
  expect(core.requestTypes).not.toContain("live.receive");
  expect(outcomes).toEqual(["settled"]);
});

test("typed code that is refused is in the notice, since no editor has it any more", () => {
  const message = {
    type: "batch" as const,
    batch_id: "code",
    base_revision: 4,
    code_changes: [
      { from: 0, to: 0, insert: "Table tags {}" },
      { from: 20, to: 24, insert: "" },
    ],
    own_waiting: [],
    created_objects: [],
  };
  const refused = {
    type: "refused",
    batch_id: "code",
    code: "code_conflict",
    message: "",
  } as const;
  expect(keptNotApplied({ message, label: "Edit code" }, refused)).toEqual({
    batch_id: "code",
    label: "Edit code",
    code: "code_conflict",
    message: "",
    written_text: "Table tags {}",
  });
});

test("RT-04.6 those the server cannot compare any more are not sent, and the diagram goes on", async () => {
  const live = await startWithKept(keptFrom({ old: 1 }, { isSentByItself: true }));
  const { session, connection, outcomes, tell, sentBatchIds, server } = live;
  await tell({ type: "reload_needed" });
  expect(outcomes).toEqual(["too_old"]);
  connection.accept();
  expect(connection.sentMessages.at(-1)).toMatchObject({ type: "join", revision: 4 });
  await tell(joinedAt(4));
  expect(session.state).toBe("live");
  expect(sentBatchIds()).toEqual([]);
  expect(server.loadCount).toBe(1);
});

test("another account's changes are neither sent nor asked about", async () => {
  const kept = keptFrom({ theirs: 4 }, { userId: "omar", isSentByItself: true });
  const { session, outcomes, tell, sentBatchIds } = await startWithKept(kept);
  await tell(joinedAt(4));
  expect(sentBatchIds()).toEqual([]);
  expect(outcomes).toEqual([]);
  expect(session.keptChanges).toEqual([]);
});

test("RT-04.3 without the right to change they wait, and go once it is back", async () => {
  const { outcomes, tell, sentBatchIds, connection, session } = await startWithKept(
    keptFrom({ mine: 4 }, { isSentByItself: true }),
  );
  await tell(joinedAt(4, "view"));
  expect(sentBatchIds()).toEqual([]);
  await tell({ type: "access", access: "edit" });
  expect(sentBatchIds()).toEqual(["mine"]);
  connection.end(closeCodes.signedOut);
  await settle();
  expect(session.keptChanges).toHaveLength(1);
  expect(outcomes).toEqual([]);
});
