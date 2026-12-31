// The client of the discussions on a fake `fetch` (DS-01 to DS-06).
import { describe, expect, test } from "vitest";

import { DiscussionsClient, type DiscussionRequests } from "./discussions-client.ts";
import { AuthRequestError, unexpectedAnswerCode } from "./server-api-request.ts";

function clientAnswering(body: unknown, status = 200) {
  const requests: { method: string | undefined; path: string; body: unknown }[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const sentBody = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    requests.push({ method: init?.method, path: String(input), body: sentBody });
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { requests, client: new DiscussionsClient("shop/1", messages, fetchFunction) };
}

const discussionsPath = "/api/diagrams/shop%2F1/discussions";
const time = "2026-12-28T09:30:00Z";

const messageBody = {
  id: "message",
  number: 1,
  author: { id: "ada", name: "Ada", avatar_id: "a1" },
  text: "Why, @{omar}?",
  mentions: [{ id: "omar", name: "Omar", avatar_id: null }],
  created_at: time,
  edited_at: null,
};
const message = {
  id: "message",
  number: 1,
  author: { id: "ada", name: "Ada", photoAddress: "/api/avatars/a1" },
  text: "Why, @{omar}?",
  mentions: [{ id: "omar", name: "Omar" }],
  createdAt: time,
  editedAt: null,
};
const threadBody = {
  id: "thread",
  anchor: { kind: "table", id: "users" },
  status: "resolved",
  started_by: null,
  started_at: time,
  resolved_by: { id: "bea", name: "Bea" },
  resolved_at: time,
  last_anchor_name: "users",
};
const thread = {
  id: "thread",
  anchor: { kind: "table", id: "users" },
  status: "resolved",
  startedBy: null,
  startedAt: time,
  resolvedBy: { id: "bea", name: "Bea" },
  resolvedAt: time,
  lastAnchorName: "users",
};
const listedThreadBody = {
  id: "thread",
  anchor: { kind: "diagram" },
  first_message_beginning: null,
  first_message_mentions: [],
  answer_count: 2,
  newest_message: { author: null, created_at: time },
  is_unread: true,
  last_anchor_name: null,
};
const listBody = { threads: [listedThreadBody], next_cursor: "7", discussion_count: 9 };
const summaryBody = {
  anchors: [{ anchor: { kind: "note", id: "todo" }, open_count: 3, unread_count: 1 }],
  unread_count: 2,
  canvas_threads: [
    {
      id: "pinned",
      anchor: { kind: "table", id: "users" },
      last_anchor_name: "users",
      pin: { x: 12.5, y: 0 },
      last_spot: { x: 100, y: -40 },
      status: "open",
      started_by: { id: "ada", name: "Ada" },
      answer_count: 1,
      is_unread: true,
    },
    {
      id: "free",
      anchor: { kind: "diagram" },
      last_anchor_name: null,
      pin: { x: -3, y: 4 },
      last_spot: null,
      status: "resolved",
      started_by: null,
      answer_count: 0,
      is_unread: false,
    },
  ],
  unread_canvas_thread_count: 1,
  discussion_count: 9,
};

describe("each request and its answer", () => {
  test("DS-01.1 a thread is started with both ids", async () => {
    const { client, requests } = clientAnswering({ ...threadBody, messages: [messageBody] }, 201);
    const started = await client.startThread({
      threadId: "thread",
      messageId: "message",
      anchor: { kind: "table", id: "users" },
      text: "Why?",
    });
    expect(started).toEqual({ thread, messages: [message] });
    expect(requests).toEqual([
      {
        method: "POST",
        path: discussionsPath,
        body: {
          thread_id: "thread",
          message_id: "message",
          anchor: { kind: "table", id: "users" },
          text: "Why?",
        },
      },
    ]);
  });

  test("DS-11.3 a canvas thread is started with its pin", async () => {
    const { client, requests } = clientAnswering({ ...threadBody, messages: [messageBody] }, 201);
    await client.startThread({
      threadId: "thread",
      messageId: "message",
      anchor: { kind: "table", id: "users" },
      pin: { x: 12.5, y: 30 },
      text: "Why?",
    });
    expect(requests[0]?.body).toEqual({
      thread_id: "thread",
      message_id: "message",
      anchor: { kind: "table", id: "users" },
      pin: { x: 12.5, y: 30 },
      text: "Why?",
    });
  });

  test("DS-01.2 DS-01.6 a message is added and changed", async () => {
    const { client, requests } = clientAnswering({ ...messageBody, author: null, edited_at: time });
    const changed = { ...message, author: null, editedAt: time };
    expect(await client.addMessage("a/b", { messageId: "message", text: "Why?" })).toEqual(changed);
    expect(await client.changeMessage("a/b", "c/d", "Why not?")).toEqual(changed);
    expect(requests).toEqual([
      {
        method: "POST",
        path: `${discussionsPath}/a%2Fb/messages`,
        body: { message_id: "message", text: "Why?" },
      },
      {
        method: "PUT",
        path: `${discussionsPath}/a%2Fb/messages/c%2Fd`,
        body: { text: "Why not?" },
      },
    ]);
  });

  test("DS-02.6 the list is read by its status and cursor", async () => {
    const { client, requests } = clientAnswering(listBody);
    expect(await client.listThreads("open", null, null)).toEqual({
      threads: [
        {
          id: "thread",
          anchor: { kind: "diagram" },
          firstMessageBeginning: null,
          firstMessageMentions: [],
          answerCount: 2,
          newestMessage: { author: null, createdAt: time },
          isUnread: true,
          lastAnchorName: null,
        },
      ],
      nextCursor: "7",
      discussionCount: 9,
    });
    await client.listThreads("resolved", "7", null);
    await client.listThreads("open", null, { kind: "table", id: "a&b" });
    expect(requests.map(({ path }) => path)).toEqual([
      `${discussionsPath}?status=open`,
      `${discussionsPath}?status=resolved&cursor=7`,
      `${discussionsPath}?status=open&anchor_kind=table&anchor_id=a%26b`,
    ]);
  });

  test("DS-12.6 the list and Mark all as read of the canvas threads say their kind", async () => {
    const sent: { path: string; body: unknown }[] = [];
    const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
      const isRead = init?.method === "PUT";
      sent.push({ path: String(path), body: isRead ? JSON.parse(String(init?.body)) : undefined });
      return isRead ? new Response(null, { status: 204 }) : Response.json(listBody);
    }) as typeof fetch;
    const words = { unreachable: "No answer.", unexpectedAnswer: "Odd answer." };
    const client = new DiscussionsClient("shop/1", words, fetchFunction, "canvas_thread");
    await client.listThreads("open", null, null);
    await client.markAllRead(9);
    const path = "/api/diagrams/shop%2F1/discussions";
    expect(sent).toEqual([
      { path: `${path}?status=open&kind=canvas_thread`, body: undefined },
      { path: `${path}/read`, body: { discussion_count: 9, kind: "canvas_thread" } },
    ]);
  });

  test("DS-02.6 AC-07.6 a thread is read from its newest page backwards", async () => {
    const { client, requests } = clientAnswering({
      ...threadBody,
      messages: [messageBody],
      next_cursor: null,
    });
    expect(await client.readThread("thread", null)).toEqual({
      thread,
      messages: [message],
      nextCursor: null,
    });
    await client.readThread("thread", "101");
    expect(requests.map(({ path }) => path)).toEqual([
      `${discussionsPath}/thread`,
      `${discussionsPath}/thread?cursor=101`,
    ]);
  });

  test("DS-03.7 the summary is read", async () => {
    const { client, requests } = clientAnswering(summaryBody);
    expect(await client.readSummary()).toEqual({
      anchors: [{ anchor: { kind: "note", id: "todo" }, openCount: 3, unreadCount: 1 }],
      unreadCount: 2,
      canvasThreads: [
        {
          id: "pinned",
          anchor: { kind: "table", id: "users" },
          lastAnchorName: "users",
          pin: { x: 12.5, y: 0 },
          lastSpot: { x: 100, y: -40 },
          status: "open",
          startedBy: { id: "ada", name: "Ada" },
          answerCount: 1,
          isUnread: true,
        },
        {
          id: "free",
          anchor: { kind: "diagram" },
          lastAnchorName: null,
          pin: { x: -3, y: 4 },
          lastSpot: null,
          status: "resolved",
          startedBy: null,
          answerCount: 0,
          isUnread: false,
        },
      ],
      unreadCanvasThreadCount: 1,
      discussionCount: 9,
    });
    expect(requests[0]?.path).toBe(`${discussionsPath}/summary`);
  });

  test("DS-04.1 DS-05.3 the status and the anchor are set", async () => {
    const { client, requests } = clientAnswering(threadBody);
    expect(await client.setThreadStatus("thread", "resolved")).toEqual(thread);
    expect(await client.attachThread("thread", { kind: "diagram" })).toEqual(thread);
    expect(requests).toEqual([
      { method: "PUT", path: `${discussionsPath}/thread/status`, body: { status: "resolved" } },
      {
        method: "PUT",
        path: `${discussionsPath}/thread/anchor`,
        body: { anchor: { kind: "diagram" } },
      },
    ]);
  });

  test("DS-13.3 a canvas thread is connected and freed with the place of its pin", async () => {
    const { client, requests } = clientAnswering(threadBody);
    const pin = { x: 12.5, y: -3 };
    await client.attachThread("thread", { kind: "table", id: "users" }, pin);
    expect(requests).toEqual([
      {
        method: "PUT",
        path: `${discussionsPath}/thread/anchor`,
        body: { anchor: { kind: "table", id: "users" }, pin },
      },
    ]);
  });

  test("DS-03.5 DS-03.6 DS-06.5 marks and deletions have no answer", async () => {
    const { client, requests } = clientAnswering(null, 204);
    await client.markThreadRead("thread", "message");
    await client.markAllRead(9);
    await client.deleteMessage("thread", "message");
    await client.deleteThread("thread");
    expect(requests).toEqual([
      { method: "PUT", path: `${discussionsPath}/thread/read`, body: { message_id: "message" } },
      { method: "PUT", path: `${discussionsPath}/read`, body: { discussion_count: 9 } },
      { method: "DELETE", path: `${discussionsPath}/thread/messages/message`, body: undefined },
      { method: "DELETE", path: `${discussionsPath}/thread`, body: undefined },
    ]);
  });
});

describe("an answer with another shape is refused", () => {
  const readThread = (client: DiscussionRequests) => client.readThread("thread", null);
  const listThreads = (client: DiscussionRequests) => client.listThreads("open", null, null);
  const readSummary = (client: DiscussionRequests) => client.readSummary();
  const threadPageBody = { ...threadBody, messages: [messageBody], next_cursor: null };
  const withMessage = (changes: object) => ({
    ...threadPageBody,
    messages: [{ ...messageBody, ...changes }],
  });

  test.each([
    ["no object", readThread, []],
    ["no messages", readThread, threadBody],
    ["a message that is none", readThread, { ...threadPageBody, messages: [null] }],
    ["an unknown status", readThread, { ...threadPageBody, status: "closed" }],
    ["an unknown anchor", readThread, { ...threadPageBody, anchor: { kind: "column", id: "a" } }],
    ["a table without its id", readThread, { ...threadPageBody, anchor: { kind: "table" } }],
    ["an author without a name", readThread, withMessage({ author: { id: "ada" } })],
    [
      "a photo that is none",
      readThread,
      withMessage({ author: { id: "ada", name: "Ada", avatar_id: 1 } }),
    ],
    ["a missing author", readThread, withMessage({ author: undefined })],
    ["a number as text", readThread, withMessage({ number: "1" })],
    ["a text that is none", readThread, withMessage({ text: 1 })],
    ["a list without its count", listThreads, { ...listBody, discussion_count: undefined }],
    [
      "a thread without its newest message",
      listThreads,
      { ...listBody, threads: [{ ...listedThreadBody, newest_message: null }] },
    ],
    ["a summary without its anchors", readSummary, { ...summaryBody, anchors: null }],
    [
      "a canvas thread without its pin",
      readSummary,
      { ...summaryBody, canvas_threads: [{ ...summaryBody.canvas_threads[0], pin: null }] },
    ],
  ])("%s", async (_what, read, body) => {
    const error = await read(clientAnswering(body).client).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AuthRequestError);
    expect((error as AuthRequestError).code).toBe(unexpectedAnswerCode);
    expect((error as AuthRequestError).message).toBe("Odd answer.");
  });
});

test("DS-09.2 the people to mention are a bare list of ids and names", async () => {
  const people = [{ id: "omar", name: "Omar" }];
  const { client, requests } = clientAnswering(people);
  expect(await client.readPeople()).toEqual(people);
  expect(requests).toEqual([{ method: "GET", path: `${discussionsPath}/people`, body: undefined }]);
  await expect(clientAnswering({ people }).client.readPeople()).rejects.toMatchObject({
    code: unexpectedAnswerCode,
  });
});
