import { expect, test } from "vitest";

import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";

import { MessageAnnouncer } from "./message-announcer.ts";

const ada = { id: "ada", name: "Ada" };
const omar = { id: "omar", name: "Omar" };

const messageOf = (
  number: number,
  author: DiscussionMessage["author"],
  text: string | null,
): DiscussionMessage => ({
  id: `message-${number}`,
  number,
  author,
  text,
  createdAt: "2026-12-28T10:00:00Z",
  editedAt: null,
});

test("DS-02.7 a message that comes in is told once, with who wrote it and without the marks", () => {
  const announcer = new MessageAnnouncer();
  const first = messageOf(1, omar, "Why two totals?");
  expect(announcer.newsIn([first], ada.id)).toBeNull();
  const messages = [first, messageOf(2, omar, "One is a **copy**.")];
  expect(announcer.newsIn(messages, ada.id)).toBe("Omar: One is a copy.");
  expect(announcer.newsIn(messages, ada.id)).toBeNull();
});

test("DS-02.7 an own message is told as sent, and several at once are all told", () => {
  const announcer = new MessageAnnouncer();
  announcer.newsIn([], ada.id);
  const messages = [
    messageOf(1, ada, "Mine"),
    messageOf(2, null, "From an account that is gone"),
    messageOf(3, omar, "His"),
  ];
  expect(announcer.newsIn(messages, ada.id)).toBe(
    "Message sent\nDeleted account: From an account that is gone\nOmar: His",
  );
});

test("DS-02.7 older messages and deleted ones are not told", () => {
  const announcer = new MessageAnnouncer();
  const newest = messageOf(5, omar, "Newest");
  announcer.newsIn([newest], ada.id);
  expect(announcer.newsIn([messageOf(4, omar, "Older"), newest], ada.id)).toBeNull();
  expect(announcer.newsIn([messageOf(4, omar, "Older")], ada.id)).toBeNull();
  expect(announcer.newsIn([messageOf(4, omar, "Older"), newest], ada.id)).toBeNull();
  expect(announcer.newsIn([newest, messageOf(6, omar, null)], ada.id)).toBeNull();
});
