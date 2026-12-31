// The core of the app that a server serves (`live-core.wasm`, live-core-worker.ts; D26), started as
// the app starts it: it takes part in live editing, which the static app's core knows nothing of.
import { afterEach, describe, expect, test } from "vitest";

import type { LiveSentBatch, LiveWaitingEvent } from "@dbtablesketch/core-protocol";

import { CoreClient } from "./core-client";
import { startLiveCoreWorkers, startStaticCoreWorkers } from "./cores-under-test";
import type { WorkerTransport } from "./worker-transport";

const liveRequests = [
  "live.start",
  "live.receive",
  "live.stop",
  "live.expect_own",
  "live.read_waiting",
  "live.read_code_edits",
] as const;
const otherPerson = "0193b8a0-0000-7000-8000-0000000000d2";

const openClients: CoreClient[] = [];

afterEach(() => {
  for (const client of openClients.splice(0)) {
    client.close();
  }
});

function startCore(startWorkers: () => WorkerTransport): CoreClient {
  const client = new CoreClient(startWorkers());
  openClients.push(client);
  return client;
}

/** A live core with a new diagram open at revision 4, and what it sent and told. */
async function startLiveDiagram() {
  const client = startCore(startLiveCoreWorkers);
  const sentBatches: LiveSentBatch[] = [];
  const toldWaiting: LiveWaitingEvent[] = [];
  client.on("live.send", ({ message }) => sentBatches.push(message));
  client.on("live.waiting", (waiting) => toldWaiting.push(waiting));
  await client.request("new", { name: "Shop", dialect: "postgresql" });
  await client.request("live.start", { revision: 4, access: "edit" });
  return { client, sentBatches, toldWaiting };
}

const rename = (client: CoreClient, name: string) =>
  client.request("apply", {
    label: "Rename diagram",
    merge_key: null,
    ops: [{ op: "diagram.update", set: { name } }],
  });

const nameOf = async (client: CoreClient) => (await client.request("diagram.summary", {})).name;

describe("the core of a server", () => {
  test("hello names the requests of live editing, and that of the static app does not", async () => {
    const [liveHello, staticHello] = await Promise.all(
      [startLiveCoreWorkers, startStaticCoreWorkers].map((startWorkers) =>
        startCore(startWorkers).request("hello", { client_version: "test" }),
      ),
    );
    expect(liveHello!.capabilities).toEqual(expect.arrayContaining([...liveRequests]));
    expect(
      staticHello!.capabilities.filter((capability) => capability.startsWith("live.")),
    ).toEqual([]);
  });

  test("a change after live.start is a batch for the server, which its confirmation ends", async () => {
    const { client, sentBatches, toldWaiting } = await startLiveDiagram();

    await rename(client, "Book shop");

    expect(sentBatches).toEqual([
      {
        type: "batch",
        batch_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        base_revision: 4,
        created_ids: [],
        operations: [{ op: "diagram.update", set: { name: "Book shop" } }],
      },
    ]);
    expect(toldWaiting.at(-1)).toEqual({ count: 1, has_unsent_code: false });

    const received = await client.request("live.receive", {
      message: {
        type: "batch",
        revision: 5,
        batch_id: sentBatches[0]!.batch_id,
        connection_id: null,
        user_id: null,
        user_name: null,
        operations: [{ op: "diagram.update", set: { name: "Book shop" } }],
        code_changes: null,
        is_code_written_again: false,
        created_ids: [],
        updated_at: "2026-12-28T09:30:00.000Z",
        replaced: [],
      },
    });
    expect(received).toEqual({ revision: 5, not_applied: [], is_own: true });
    expect(toldWaiting.at(-1)).toEqual({ count: 0, has_unsent_code: false });
  });

  const typedTable = "Table customers {\n  id int [pk]\n  name text\n}\n";

  /** Types the table over the text of an empty diagram, and gives the errors. */
  async function typeTable(client: CoreClient) {
    const written = await client.request("dbml.get", {});
    const edited = await client.request("dbml.edit", {
      changes: [{ from: 0, to: written.text.length, insert: typedTable }],
      editor_revision: written.text_revision,
    });
    return edited.errors;
  }

  test("RT-06.1 typed code changes the diagram and is a batch that names what is new", async () => {
    const { client, sentBatches } = await startLiveDiagram();

    expect(await typeTable(client)).toEqual([]);

    expect(await client.request("diagram.summary", {})).toMatchObject({ tables: 1, columns: 2 });
    expect(sentBatches).toHaveLength(1);
    const [batch] = sentBatches;
    const createdObjects = batch && "created_objects" in batch ? batch.created_objects : [];
    expect(createdObjects.map(({ kind, name }) => `${kind} ${name}`).sort()).toEqual([
      "column customers.id",
      "column customers.name",
      "table customers",
    ]);
  });

  test("typed code changes a diagram that is not live, as in the playground of a server", async () => {
    const client = startCore(startLiveCoreWorkers);
    await client.request("new", { name: "Shop", dialect: "postgresql" });

    expect(await typeTable(client)).toEqual([]);

    expect(await client.request("diagram.summary", {})).toMatchObject({ tables: 1, columns: 2 });
  });

  test("a refused change is taken back and named", async () => {
    const { client, sentBatches } = await startLiveDiagram();
    await rename(client, "Book shop");

    const received = await client.request("live.receive", {
      message: {
        type: "refused",
        batch_id: sentBatches[0]!.batch_id,
        code: "forbidden",
        message: "You can no longer change this diagram",
        details: { user_id: otherPerson },
      },
    });

    expect(received.not_applied).toEqual([
      {
        batch_id: sentBatches[0]!.batch_id,
        label: "Rename diagram",
        code: "forbidden",
        message: "You can no longer change this diagram",
        details: { user_id: otherPerson },
        written_text: "Book shop",
      },
    ]);
    expect(await nameOf(client)).toBe("Shop");
  });

  test("after live.stop changes wait, and the next live.start sends them", async () => {
    const { client, sentBatches } = await startLiveDiagram();
    await client.request("live.stop", {});
    await rename(client, "Book shop");
    expect(sentBatches).toEqual([]);
    const { changes } = await client.request("live.read_waiting", {});

    await client.request("live.start", { revision: 4, access: "edit" });

    expect(sentBatches).toHaveLength(1);
    // What a recovery draft keeps is what is sent.
    expect(changes).toEqual([
      { message: sentBatches[0], label: expect.any(String), written_text: "Book shop" },
    ]);
    expect(await nameOf(client)).toBe("Book shop");
  });
});
