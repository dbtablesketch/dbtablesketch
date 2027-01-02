// The client of the assistant's route, on a fake `fetch`.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import {
  answerBrokeOffCode,
  AssistantClient,
  type AnswerEvent,
  type AssistantQuestion,
} from "./assistant-client.ts";
import { unexpectedAnswerCode, unreachableCode } from "./server-api-request.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
const renamePosts: Operation = { op: "table.update", id: "posts-id", set: { name: "articles" } };
const question: AssistantQuestion = {
  providerHost: "api.example.com",
  keyOwner: "instance",
  revision: 7,
  messages: [{ author: "person", text: "Rename posts." }],
  selectedTableIds: ["posts-id"],
  isReview: false,
  suggestedOperations: [],
};

/** The stream of these events, as the server writes it. */
const streamOf = (...events: unknown[]) =>
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");

function clientAnswering(answer: () => Response | Promise<Response>) {
  const requests: { path: string; init: RequestInit | undefined }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(path), init });
    return answer();
  }) as typeof fetch;
  return { client: new AssistantClient("a diagram", clientMessages, fetchFunction), requests };
}

const eventStream = (body: string) =>
  new Response(body, { headers: { "Content-Type": "text/event-stream" } });

/** Every event, and the code of the failure behind them. */
async function readAnswer(client: AssistantClient, asked: AssistantQuestion = question) {
  const events: AnswerEvent[] = [];
  try {
    for await (const event of client.ask(asked, new AbortController().signal)) {
      events.push(event);
    }
  } catch (error) {
    return { events, code: (error as { code?: string }).code };
  }
  return { events, code: null };
}

test("AI-06.1 a question goes out once, with the revision, the selected tables, the host and whose key it is", async () => {
  const { client, requests } = clientAnswering(() =>
    eventStream(streamOf({ type: "ended", messages_left: null })),
  );
  await readAnswer(client);
  await readAnswer(client, { ...question, suggestedOperations: [renamePosts] });
  expect(requests.map(({ path, init }) => [path, init?.method])).toEqual([
    ["/api/diagrams/a%20diagram/assistant/answers", "POST"],
    ["/api/diagrams/a%20diagram/assistant/answers", "POST"],
  ]);
  const [firstBody, secondBody] = requests.map(({ init }) => JSON.parse(String(init?.body)));
  const sent = {
    provider_host: "api.example.com",
    key_owner: "instance",
    revision: 7,
    messages: question.messages,
    selected_table_ids: ["posts-id"],
  };
  expect(firstBody).toEqual(sent);
  expect(secondBody).toEqual({ ...sent, suggested_ops: [renamePosts] });
});

test("AI-04.1 a question for a review says so", async () => {
  const { client, requests } = clientAnswering(() =>
    eventStream(streamOf({ type: "ended", messages_left: null })),
  );
  await readAnswer(client, { ...question, isReview: true });
  expect(JSON.parse(String(requests[0]?.init?.body))).toMatchObject({ is_review: true });
});

test("every event comes in its order, and one that is not known is passed over", async () => {
  const finding = { title: "No index", reason: "Slow.", table_ids: ["posts-id"] };
  const { client } = clientAnswering(() =>
    eventStream(
      `:\n\n${streamOf(
        { type: "text", text: "Yes" },
        { type: "of_a_newer_server", anything: 1 },
        { type: "part", ops: [renamePosts], part_count: 1, added_table_count: 0 },
        {
          type: "findings",
          findings: [
            { ...finding, unknown_tables: ["blogs"] },
            { ...finding, unknown_tables: [], ops: [renamePosts] },
            { ...finding, unknown_tables: [], change_problem: "It changes nothing." },
          ],
        },
        { type: "layout", table_ids: [], group_ids: ["a-group"] },
        { type: "suggestion", ops: [renamePosts], added_table_count: 0, revision: 7 },
        { type: "left_out", reasons: ["No such table."] },
        { type: "cut_off" },
        { type: "failed", code: "assistant_busy", message: "Busy." },
        { type: "ended", messages_left: 3 },
      )}`,
    ),
  );
  expect(await readAnswer(client)).toEqual({
    code: null,
    events: [
      { type: "text", text: "Yes" },
      { type: "part", operations: [renamePosts], addedTableCount: 0 },
      {
        type: "findings",
        findings: [
          { title: "No index", reason: "Slow.", tableIds: ["posts-id"], unknownTables: ["blogs"] },
          {
            title: "No index",
            reason: "Slow.",
            tableIds: ["posts-id"],
            unknownTables: [],
            operations: [renamePosts],
          },
          {
            title: "No index",
            reason: "Slow.",
            tableIds: ["posts-id"],
            unknownTables: [],
            changeProblem: "It changes nothing.",
          },
        ],
      },
      { type: "layout", layout: { tableIds: [], groupIds: ["a-group"] } },
      { type: "suggestion", operations: [renamePosts], addedTableCount: 0 },
      { type: "left_out", reasons: ["No such table."] },
      { type: "cut_off" },
      { type: "failed", code: "assistant_busy" },
      { type: "ended", messagesLeft: 3 },
    ],
  });
});

test("AI-11.4 a stream without its last event broke off, wherever it was cut", async () => {
  const whole = streamOf({ type: "text", text: "Yes" }, { type: "ended", messages_left: null });
  for (let cut = 1; cut < whole.length; cut++) {
    const { client } = clientAnswering(() => eventStream(whole.slice(0, cut)));
    expect((await readAnswer(client)).code, `at ${cut}`).toBe(answerBrokeOffCode);
  }
});

test("AI-11.4 a connection that fails in the middle broke off, and what came before is there", async () => {
  const { client, requests } = clientAnswering(() => {
    let isFirst = true;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (isFirst) {
          isFirst = false;
          controller.enqueue(new TextEncoder().encode(streamOf({ type: "text", text: "Yes" })));
        } else {
          controller.error(new TypeError("network error"));
        }
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
  });
  expect(await readAnswer(client)).toEqual({
    events: [{ type: "text", text: "Yes" }],
    code: answerBrokeOffCode,
  });
  expect(requests).toHaveLength(1);
});

test("AI-01.6 a refusal before the stream is thrown with its code", async () => {
  const { client } = clientAnswering(
    () =>
      new Response(JSON.stringify({ error: { code: "provider_changed", message: "Changed." } }), {
        status: 409,
      }),
  );
  expect(await readAnswer(client)).toEqual({ events: [], code: "provider_changed" });
});

test.each([
  ["no connection", () => Promise.reject(new TypeError("failed")), unreachableCode],
  ["a page of a proxy", () => new Response("<html></html>"), unexpectedAnswerCode],
  ["no JSON", () => eventStream("data: {\n\n"), unexpectedAnswerCode],
  ["a text without a text", () => eventStream(streamOf({ type: "text" })), unexpectedAnswerCode],
  [
    "an operation without a name",
    () => eventStream(streamOf({ type: "part", ops: [{}], added_table_count: 1 })),
    unexpectedAnswerCode,
  ],
])("AI-11.3 %s is a failure", async (_name, answer, code) => {
  expect(await readAnswer(clientAnswering(answer).client)).toEqual({ events: [], code });
});
