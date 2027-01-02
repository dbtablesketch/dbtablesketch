// A large answer with render data comes from the core's worker in parts (PF-04.1), and is the same
// answer, so the same picture, as in one message. The Rust core runs in its real worker here.
import { afterEach, describe, expect, test, vi } from "vitest";

import type { CoreMessage, RenderData } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { diagramSvg } from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import { lightThemeColors } from "#lib/features/canvas-ui/image-export/image-colors.ts";

import { CoreClient } from "./core-client";
import { coresUnderTest } from "./cores-under-test";
import { messageJoiner, partsOfMessage, type RenderAnswerPart } from "./render-answer-parts";
import { createTypescriptCore } from "./ts-core";

/** What one message may hold: objects, and the columns and indexes that tables show. */
const largestWeight = 400;
const weightOf = (render: RenderData[]) =>
  render.reduce(
    (weight, data) =>
      weight + (data.kind === "table" ? 1 + data.columns.length + data.indexes.length : 1),
    0,
  );

const tableTotal = 600;
/** Tables of four columns with an index, each with a line to the one in the middle before it. */
const sql = Array.from(
  { length: tableTotal },
  (_, index) => `CREATE TABLE table_${index} (
  id int PRIMARY KEY, name varchar(40) NOT NULL, note text,
  parent_id int REFERENCES table_${Math.floor(index / 2)} (id)
);
CREATE INDEX table_${index}_name ON table_${index} (name);`,
).join("\n");
const sqlBytes = () => new TextEncoder().encode(sql).buffer as ArrayBuffer;

/** Every message of the core's worker that brings render data, as the page gets it. */
function recordRenderMessages(): { part_of?: number; render: RenderData[] }[] {
  const recorded: { part_of?: number; render: RenderData[] }[] = [];
  const PageWorker = globalThis.Worker;
  vi.stubGlobal(
    "Worker",
    class extends PageWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", ({ data }: MessageEvent) => {
          const message = data as { part_of?: number; result?: { render?: RenderData[] } } | null;
          if (message?.result?.render) {
            recorded.push({ part_of: message.part_of, render: message.result.render });
          }
        });
      }
    },
  );
  return recorded;
}

afterEach(() => vi.unstubAllGlobals());

const drawn = (render: RenderData[]) =>
  diagramSvg(render, {
    style: "onlineDocs",
    background: "style",
    scale: 1,
    notation: "crows_foot",
    dialect: "postgresql",
    gridStyle: "lines",
    lineLabels: "none",
    colors: lightThemeColors,
  });

describe.each(coresUnderTest)("render data of $moduleName", ({ startWorkers }) => {
  test("PF-04.1 a large answer comes in parts of a bounded size, and the picture is the same as from one message", async () => {
    const messages = recordRenderMessages();
    const client = new CoreClient(startWorkers());
    await client.request("open", { bytes: sqlBytes(), format: "sql", name: "Large" });
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    const reference = new CoreClient(inProcessTransport(createTypescriptCore()));
    await reference.request("open", { bytes: bytes.slice(0) });

    for (const detail of ["compact", "full"] as const) {
      messages.length = 0;
      const { render } = await client.request("render.get", { scope: "all", detail });
      const whole = await reference.request("render.get", { scope: "all", detail });
      expect(render.filter(({ kind }) => kind === "table")).toHaveLength(tableTotal);
      expect(render).toEqual(whole.render);
      expect(drawn(render)).toEqual(drawn(whole.render));
      expect(messages.length).toBeGreaterThan(2);
      expect(Math.max(...messages.map((message) => weightOf(message.render)))).toBeLessThanOrEqual(
        largestWeight,
      );
      // Only the last one is the answer.
      expect(messages.filter((message) => message.part_of === undefined)).toEqual([
        messages.at(-1),
      ]);
    }
    client.close();
    reference.close();
  }, 60_000);
});

describe("parts of a message", () => {
  const note = (id: string) => ({ kind: "note", id }) as RenderData;
  const answer = (id: number, render: RenderData[]): CoreMessage => ({
    v: 1,
    id,
    ok: true,
    revision: 7,
    result: { render, other: "kept" },
  });
  const joined = (messages: (CoreMessage | RenderAnswerPart)[]) => {
    const join = messageJoiner();
    return messages.map(join).filter((message) => message !== null);
  };

  test("every size of answer is the same again once it is joined", () => {
    for (let count = 0; count <= 7; count += 1) {
      const message = answer(
        3,
        Array.from({ length: count }, (_, index) => note(`note-${index}`)),
      );
      const parts = partsOfMessage(message, 3);
      expect(parts).toHaveLength(Math.max(1, Math.ceil(count / 3)));
      expect(joined(parts)).toEqual([message]);
    }
  });

  test("an object larger than a part has a message of its own", () => {
    const wide = { kind: "table", id: "wide", columns: Array(9), indexes: [] } as unknown;
    const message = answer(1, [note("before"), wide as RenderData, note("after")]);
    expect(partsOfMessage(message, 3)).toHaveLength(3);
    expect(joined(partsOfMessage(message, 3))).toEqual([message]);
  });

  test("other answers, failures and events stay one message, also between the parts of two answers", () => {
    const event = { v: 1, event: "dirty", revision: 7, payload: { dirty: true } } as CoreMessage;
    const failure = {
      v: 1,
      id: 4,
      ok: false,
      revision: 7,
      error: { code: "not_found", message: "Gone", details: {} },
    } as CoreMessage;
    const empty = { v: 1, id: 5, ok: true, revision: 7, result: null } as unknown as CoreMessage;
    for (const message of [event, failure, empty]) {
      expect(partsOfMessage(message, 1)).toEqual([message]);
    }
    const first = answer(1, [note("a"), note("b")]);
    const second = answer(2, [note("c"), note("d")]);
    const [firstPart, firstRest] = partsOfMessage(first, 1);
    const [secondPart, secondRest] = partsOfMessage(second, 1);
    expect(
      joined([firstPart!, event, secondPart!, failure, firstRest!, empty, secondRest!]),
    ).toEqual([event, failure, first, empty, second]);
  });
});
