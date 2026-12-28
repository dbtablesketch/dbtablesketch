// The live session with the core of a server (`live-core.wasm`) in its worker: what a person changes
// around a lost connection reaches the server once, under the id it had.
import { afterEach, expect, test, vi } from "vitest";

import {
  batchAt,
  comeBack,
  joinedAt,
  liveSessionWith,
} from "#lib/features/live/live-session-steps.ts";

import { CoreClient } from "./core-client";
import { startLiveCoreWorkers } from "./cores-under-test";

const openClients: CoreClient[] = [];

afterEach(() => {
  for (const client of openClients.splice(0)) {
    client.close();
  }
});

const rename = (client: CoreClient, name: string) =>
  client.request("apply", {
    label: "Rename diagram",
    merge_key: null,
    ops: [{ op: "diagram.update", set: { name } }],
  });

test("RT-04.5 a batch sent before the loss and one made offline are sent under their ids", async () => {
  const core = new CoreClient(startLiveCoreWorkers());
  openClients.push(core);
  const live = liveSessionWith({
    core,
    loadDiagram: async () => ({
      revision: 4,
      access: "edit",
      open: async () => void (await core.request("new", { name: "Shop", dialect: "postgresql" })),
    }),
  });
  const { session, connection, timer } = live;
  const becomes = (check: () => void) => vi.waitFor(check, { timeout: 20_000 });
  const sentBatches = () => connection.sentMessages.filter((message) => message.type === "batch");

  await session.start();
  await becomes(() => expect(connection.isInUse).toBe(true));
  connection.accept();
  connection.tell(joinedAt(4));
  await becomes(() => expect(session.state).toBe("live"));

  await rename(core, "Book shop");
  await becomes(() => expect(sentBatches()).toHaveLength(1));
  connection.end();
  await becomes(() => expect(timer.nextDelay).toBe(1000));
  await rename(core, "Book store");
  expect(session.waitingCount).toBe(2);
  expect(sentBatches()).toHaveLength(1);

  timer.advance(1000);
  await becomes(() => expect(connection.isInUse).toBe(true));
  await comeBack(live, 5);
  await becomes(() => expect(sentBatches()).toHaveLength(3));
  const [before, again, offline] = sentBatches();
  expect(again).toEqual(before);
  expect(offline!.batch_id).not.toBe(before!.batch_id);

  // The server had stored the first one before the connection was lost.
  connection.tell(batchAt(5, before!.batch_id));
  await becomes(() => expect(session.waitingCount).toBe(1));
  connection.tell({ type: "refused", batch_id: offline!.batch_id, code: "forbidden", message: "" });
  await becomes(() => expect(session.waitingCount).toBe(0));
  expect((await core.request("diagram.summary", {})).name).toBe("Book shop");
  session.close();
}, 60_000);

test("a diagram changed before it was live is sent only what comes after, and an undo of before", async () => {
  const core = new CoreClient(startLiveCoreWorkers());
  openClients.push(core);
  const { session, connection } = liveSessionWith({ core });
  const becomes = (check: () => void) => vi.waitFor(check, { timeout: 20_000 });
  const sentBatches = () => connection.sentMessages.filter((message) => message.type === "batch");
  await core.request("new", { name: "Shop", dialect: "postgresql" });
  await rename(core, "Book shop");

  // Saved whole at this point, so the server has the name.
  session.startWithOpen({ revision: 1, access: "admin" });
  const undone = core.request("undo", {});
  await becomes(() => expect(connection.isInUse).toBe(true));
  await undone;
  expect(session.waitingCount).toBe(1);
  connection.accept();
  connection.tell(joinedAt(1));
  await becomes(() => expect(sentBatches()).toHaveLength(1));
  expect(sentBatches()[0]).toMatchObject({
    base_revision: 1,
    operations: [{ op: "changes.revert" }],
  });
  expect((await core.request("diagram.summary", {})).name).toBe("Shop");
  session.close();
}, 60_000);
