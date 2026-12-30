// The script that tries a real provider, without one: what it counts in the conversations of both kinds,
// what it passes on and what it keeps. `apps/web/tests/server/assistant-trying-a-provider.spec.ts` runs
// the whole of it against the real server and a provider inside the test.
import { afterEach, describe, expect, test } from "bun:test";

import { fixedRequests } from "./fixed-requests";
import { countPatches, startProviderRecorder } from "./provider-recorder";
import { type RequestResult, readEvents, writeAnswer, writeSummary } from "./try-real-provider";

const refusal = "Nothing of this patch was kept. Correct it and send the whole patch again.";
const kept = "The patch fits. All patches of this answer together add 1 tables.";

/** A turn of the model with these calls, and what each was answered. */
type Turn = { tool: string; answer: string }[];

/** The conversation in the form of Chat Completions. */
function chatConversation(turns: Turn[]): Record<string, unknown>[] {
  return turns.flatMap((turn, turnNumber) => [
    {
      role: "assistant",
      content: null,
      tool_calls: turn.map(({ tool }, callNumber) => ({
        id: `call_${turnNumber}_${callNumber}`,
        type: "function",
        function: { name: tool, arguments: "{}" },
      })),
    },
    ...turn.map(({ answer }, callNumber) => ({
      role: "tool",
      tool_call_id: `call_${turnNumber}_${callNumber}`,
      content: answer,
    })),
  ]);
}

/** The same in the form of the Messages API. */
function messagesConversation(turns: Turn[]): Record<string, unknown>[] {
  return turns.flatMap((turn, turnNumber) => [
    {
      role: "assistant",
      content: [
        { type: "text", text: "I look." },
        ...turn.map(({ tool }, callNumber) => ({
          type: "tool_use",
          id: `call_${turnNumber}_${callNumber}`,
          name: tool,
          input: {},
        })),
      ],
    },
    {
      role: "user",
      content: turn.map(({ answer }, callNumber) => ({
        type: "tool_result",
        tool_use_id: `call_${turnNumber}_${callNumber}`,
        content: answer,
      })),
    },
  ]);
}

const question = { role: "user", content: "Add returns." };
const patch = (answer: string) => ({ tool: "suggest_changes", answer });
const reading = { tool: "read_tables", answer: "Nothing of this patch was kept, says a table." };

for (const [kind, conversationOf] of [
  ["Chat Completions", chatConversation],
  ["the Messages API", messagesConversation],
] as const) {
  describe(`counting the patches of ${kind}`, () => {
    const count = (turns: Turn[]) => countPatches([question, ...conversationOf(turns)]);

    test("an answer in words has none", () => {
      expect(count([])).toEqual({ sent: 0, refused: 0, refusedAtFirstTry: 0 });
      expect(count([[reading]])).toEqual({ sent: 0, refused: 0, refusedAtFirstTry: 0 });
    });

    test("a correction that is refused too is no first try, also after reading tables", () => {
      const turns = [
        [patch(kept), patch(refusal)],
        [reading],
        [patch(refusal)],
        [patch(kept)],
        [patch(refusal)],
      ];
      expect(count(turns)).toEqual({ sent: 5, refused: 3, refusedAtFirstTry: 2 });
    });
  });
}

describe("the recorder before a provider", () => {
  const stops: (() => Promise<void>)[] = [];
  afterEach(async () => {
    await Promise.all(stops.splice(0).map((stop) => stop()));
  });

  /** A provider that answers with this, and the recorder before it. */
  function startBoth(answer: () => Response) {
    const received: { path: string; headers: Headers; body: string }[] = [];
    const provider = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const { pathname } = new URL(request.url);
        received.push({ path: pathname, headers: request.headers, body: await request.text() });
        return answer();
      },
    });
    const recorder = startProviderRecorder(`http://127.0.0.1:${provider.port}/v1/`);
    stops.push(
      () => provider.stop(true),
      () => recorder.stop(),
    );
    return { recorder, received };
  }

  const body = JSON.stringify({
    model: "example-model",
    messages: [{ role: "system", content: "The instructions" }, question],
  });

  test("passes the request and the stream on, and keeps the conversation without the key", async () => {
    const stream = 'data: {"choices":[]}\n\ndata: [DONE]\n\n';
    const { recorder, received } = startBoth(
      () => new Response(stream, { headers: { "content-type": "text/event-stream" } }),
    );

    const answer = await fetch(`${recorder.address}/chat/completions`, {
      method: "POST",
      headers: { authorization: "Bearer a-key", "content-type": "application/json" },
      body,
    });

    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/event-stream");
    expect(await answer.text()).toBe(stream);
    expect(received).toHaveLength(1);
    expect(received[0]?.path).toBe("/v1/chat/completions");
    expect(received[0]?.headers.get("authorization")).toBe("Bearer a-key");
    expect(received[0]?.body).toBe(body);
    expect(recorder.takeConversation()).toEqual([question]);
    expect(recorder.takeConversation()).toBeNull();
  });

  test("passes a refusal and a redirect on as they are", async () => {
    const answers = [
      new Response("{}", { status: 429, headers: { "retry-after": "7" } }),
      new Response(null, { status: 307, headers: { location: "http://127.0.0.1:1/" } }),
    ];
    const { recorder, received } = startBoth(() => answers.shift() ?? new Response());
    const ask = () => fetch(recorder.address, { method: "POST", body, redirect: "manual" });

    const busy = await ask();
    expect(busy.status).toBe(429);
    expect(busy.headers.get("retry-after")).toBe("7");
    expect((await ask()).status).toBe(307);
    expect(received).toHaveLength(2);
  });
});

test("the events of a stream are read without its signs of life", () => {
  const stream = ':\n\ndata: {"type":"text","text":"Seven."}\n\n:\n\ndata: {"type":"ended"}\n\n';
  expect(readEvents(stream)).toEqual([{ type: "text", text: "Seven." }, { type: "ended" }]);
});

test("there are two requests of each kind, about diagrams that have the selected tables", () => {
  const kinds = fixedRequests.map((request) => request.name.split("-")[0]);
  expect(kinds).toEqual(
    ["generate", "add", "review", "explain", "refactor"].flatMap((kind) => [kind, kind]),
  );
  for (const request of fixedRequests) {
    const tableNames = request.readDocument().schema.tables.map((table) => table.name);
    expect(tableNames.length > 0).toBe(!request.name.startsWith("generate"));
    for (const name of request.selectedTables ?? []) {
      expect(tableNames).toContain(name);
    }
  }
});

test("the summary and an answer say what a person has to look at", () => {
  const result: RequestResult = {
    name: "add-returns",
    text: "Add returns.",
    events: [
      { type: "text", text: "I add " },
      { type: "text", text: "a table." },
      { type: "findings", findings: [{ title: "No index", reason: "Orders are searched." }] },
      { type: "suggestion", ops: [], added_table_count: 1, revision: 1 },
      { type: "left_out", reasons: ["It changes nothing."] },
      { type: "ended", messages_left: null },
    ],
    patches: { sent: 3, refused: 2, refusedAtFirstTry: 1 },
    seconds: 4.31,
    applyProblem: null,
  };
  const failed: RequestResult = {
    ...result,
    name: "review-shop",
    events: [{ type: "failed", code: "assistant_busy", message: "Busy." }, { type: "ended" }],
    patches: { sent: 0, refused: 0, refusedAtFirstTry: 0 },
  };

  const summary = writeSummary("example-model", [result, failed]);
  expect(summary).toContain("| add-returns | 3 | 1 | 2 | 1 | 1 | 1 | whole | 4.3 |");
  expect(summary).toContain("| review-shop | 0 | 0 | 0 | 0 | 0 | 0 | assistant_busy | 4.3 |");
  expect(summary).toContain("1 of 3 patches were refused at the first try.");

  const answer = writeAnswer(result);
  expect(answer).toContain("I add a table.");
  expect(answer).toContain("- No index: Orders are searched.");
  expect(answer).toContain("- It changes nothing.");
  expect(answer).toEndWith("Ended: whole\n");
});
