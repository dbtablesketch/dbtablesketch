// The pretend server answers as the real one does where the panel depends on it.
import { expect, test } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { ada, answer, omar, startThread, usersTable } from "./discussions-under-test.ts";
import { FakeDiscussions } from "./fake-discussions.ts";

const codeOf = (request: Promise<unknown>) =>
  request.then(
    () => null,
    (error: unknown) => (error instanceof AuthRequestError ? error.code : error),
  );

test("DS-06.1 DS-06.4 each level may do what it may on the server", async () => {
  const server = new FakeDiscussions();
  const asAda = server.requestsOf(ada);
  const threadId = await startThread(asAda, "Why?");
  const asViewer = server.requestsOf(omar, "view");
  expect(await codeOf(asViewer.setThreadStatus(threadId, "resolved"))).toBe("forbidden");
  expect(await codeOf(asViewer.readThread(threadId, null))).toBeNull();
  await answer(server.requestsOf(omar), threadId, "Because");
  expect(await codeOf(asAda.deleteThread(threadId))).toBe("forbidden");
  expect(await codeOf(server.requestsOf(omar, "edit").deleteThread(threadId))).toBeNull();
  expect(await codeOf(asAda.readThread(threadId, null))).toBe("not_found");
});

test("DS-01.1 DS-10.4 an object that is gone and a wrong text are refused", async () => {
  const server = new FakeDiscussions({ hasObject: (anchor) => anchor.kind === "diagram" });
  const requests = server.requestsOf(ada);
  expect(await codeOf(startThread(requests, "Why?", usersTable))).toBe("anchor_not_found");
  expect(await codeOf(startThread(requests, " "))).toBe("invalid_fields");
  expect(await codeOf(startThread(requests, "😀".repeat(10_000)))).toBeNull();
  expect(await codeOf(startThread(requests, "a".repeat(10_001)))).toBe("invalid_fields");
});

test("DS-03.4 DS-03.6 DS-03.7 unread is what others wrote after the first look", async () => {
  const server = new FakeDiscussions();
  const [asAda, asOmar] = [server.requestsOf(ada), server.requestsOf(omar)];
  await startThread(asOmar, "Before the first look");
  expect((await asAda.readSummary()).unreadCount).toBe(0);
  const threadId = await startThread(asOmar, "Why?", usersTable);
  await startThread(asAda, "My own");
  expect(await asAda.readSummary()).toMatchObject({
    anchors: [
      { anchor: { kind: "diagram" }, openCount: 2, unreadCount: 0 },
      { anchor: usersTable, openCount: 1, unreadCount: 1 },
    ],
    unreadCount: 1,
    discussionCount: 3,
  });
  await asOmar.setThreadStatus(threadId, "resolved");
  expect(await asAda.readSummary()).toMatchObject({ anchors: [{ openCount: 2 }], unreadCount: 1 });
});

test("DS-01.7 what a deleted account wrote stays without its name", async () => {
  const server = new FakeDiscussions();
  const threadId = await startThread(server.requestsOf(omar), "Why?");
  server.deleteAccount(omar.id);
  const { thread, messages } = await server.requestsOf(ada).readThread(threadId, null);
  expect(thread.startedBy).toBeNull();
  expect(messages[0]).toMatchObject({ author: null, text: "Why?" });
});

test("DS-09.1 the pretend server names the people as they are called now, and one that is gone as deleted", async () => {
  const [omar, mia] = ["omar", "mia"].map((id) => ({ id, name: id }));
  const server = new FakeDiscussions({ people: [omar!, mia!] });
  const requests = server.requestsOf(omar!);
  expect(await requests.readPeople()).toEqual([mia]);
  const ids = { threadId: "thread", messageId: "message" };
  const start = (text: string) =>
    requests.startThread({ ...ids, anchor: { kind: "diagram" }, text });
  await expect(start("Ask @{omar}")).rejects.toMatchObject({ code: "mention_not_allowed" });
  await start("Ask @{mia}");
  server.renamePerson("mia", "Mia");
  const messagesNow = async () => (await requests.readThread("thread", null)).messages;
  expect(await messagesNow()).toMatchObject([{ mentions: [{ id: "mia", name: "Mia" }] }]);
  // Who can open it no more stays in a message, and is in no new one.
  server.removePerson("mia");
  await requests.changeMessage("thread", "message", "Please ask @{mia}");
  await expect(
    requests.addMessage("thread", { messageId: "second", text: "@{mia}" }),
  ).rejects.toMatchObject({ code: "mention_not_allowed" });
  server.deleteAccount("mia");
  expect(await messagesNow()).toMatchObject([{ text: "Please ask @{deleted}", mentions: [] }]);
});
