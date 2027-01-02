// The small rules of the panel's components: rights, names, times and the length of a message.
import { describe, expect, test } from "vitest";

import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import {
  discussedObject,
  noteName,
  objectGoneSentence,
  type FoundObject,
} from "./discussion-object.ts";
import {
  canChangeMessage,
  canDeleteMessage,
  canDeleteThread,
  canWrite,
  type DiscussionReader,
} from "./discussion-rights.ts";
import { canBeSent, shownCharacterCount } from "./message-length.ts";
import { describeExactMessageTime, describeMessageTime } from "./thread-times.ts";
import type { ThreadView } from "./thread-state.svelte.ts";

const ada = { id: "ada", name: "Ada" };
const omar = { id: "omar", name: "Omar" };
const writtenAt = "2026-12-28T10:00:00Z";

const adaWith = (level: AccessLevel): DiscussionReader => ({ userId: ada.id, level });

function messageBy(author: typeof ada | null, text: string | null = "Hello"): DiscussionMessage {
  return {
    id: "message",
    number: 1,
    author,
    text,
    mentions: [],
    createdAt: writtenAt,
    editedAt: null,
  };
}

function threadWith(messages: DiscussionMessage[], olderCursor: string | null = null): ThreadView {
  return {
    kind: "ready",
    thread: {
      id: "thread",
      anchor: { kind: "diagram" },
      status: "open",
      startedBy: ada,
      startedAt: writtenAt,
      resolvedBy: null,
      resolvedAt: null,
      lastAnchorName: null,
    },
    messages,
    olderCursor,
  };
}

describe("rights", () => {
  test("DS-06.6 with view nothing can be written, changed or deleted", () => {
    const reader = adaWith("view");
    expect(canWrite(reader)).toBe(false);
    expect(canChangeMessage(reader, messageBy(ada))).toBe(false);
    expect(canDeleteMessage(reader, messageBy(ada))).toBe(false);
    expect(canDeleteThread(reader, threadWith([messageBy(ada)]))).toBe(false);
  });

  test("DS-06.6 with comment only one's own messages and discussions can be deleted", () => {
    const reader = adaWith("comment");
    expect(canWrite(reader)).toBe(true);
    expect(canChangeMessage(reader, messageBy(ada))).toBe(true);
    expect(canDeleteMessage(reader, messageBy(ada))).toBe(true);
    expect(canChangeMessage(reader, messageBy(omar))).toBe(false);
    expect(canDeleteMessage(reader, messageBy(omar))).toBe(false);
    expect(canDeleteMessage(reader, messageBy(null))).toBe(false);
    expect(canDeleteThread(reader, threadWith([messageBy(ada)]))).toBe(true);
    expect(canDeleteThread(reader, threadWith([messageBy(ada), messageBy(omar)]))).toBe(false);
    // Whose the older messages are is not known here.
    expect(canDeleteThread(reader, threadWith([messageBy(ada)], "older"))).toBe(false);
  });

  test("DS-06.6 with edit and admin everything can be deleted and only one's own changed", () => {
    for (const level of ["edit", "admin"] as const) {
      const reader = adaWith(level);
      expect(canDeleteMessage(reader, messageBy(omar))).toBe(true);
      expect(canDeleteMessage(reader, messageBy(null))).toBe(true);
      expect(canChangeMessage(reader, messageBy(omar))).toBe(false);
      expect(canDeleteThread(reader, threadWith([messageBy(omar)], "older"))).toBe(true);
    }
  });

  test("DS-06.5 a deleted message can be neither changed nor deleted", () => {
    const reader = adaWith("admin");
    expect(canChangeMessage(reader, messageBy(ada, null))).toBe(false);
    expect(canDeleteMessage(reader, messageBy(ada, null))).toBe(false);
  });
});

describe("what a discussion is about", () => {
  const find = (found: FoundObject) => () => found;
  const there = find({ state: "there", name: "orders" });
  const deleted = find({ state: "deleted", lastName: null, deletedBy: null });
  const ordersTable = { kind: "table", id: "orders" } as const;

  test("DS-02.3 an object has its name, and one that is not in the diagram says so", () => {
    expect(discussedObject(ordersTable, there)).toEqual({
      kind: "table",
      name: "orders",
      isOnCanvas: true,
      notOnCanvasReason: null,
    });
    expect(discussedObject({ kind: "group", id: "gone" }, deleted)).toEqual({
      kind: "group",
      name: "Deleted group",
      isOnCanvas: false,
      notOnCanvasReason: "This group was deleted.",
    });
    expect(discussedObject({ kind: "diagram" }, deleted).name).toBe("Whole diagram");
  });

  test("DS-05.1 a deleted object has its last name, the one seen here before the server's", () => {
    expect(discussedObject(ordersTable, deleted, "orders").name).toBe("Deleted table orders");
    const seen = find({ state: "deleted", lastName: "purchases", deletedBy: "Omar" });
    expect(discussedObject(ordersTable, seen, "orders").name).toBe("Deleted table purchases");
    // Once it is back the last name says nothing.
    expect(discussedObject(ordersTable, there, "purchases").name).toBe("orders");
  });

  test("DS-05.1 while the diagram loads nothing is called deleted", () => {
    const { name, isOnCanvas } = discussedObject(ordersTable, find({ state: "unknown" }), "orders");
    expect(name).toBe("Table");
    expect(isOnCanvas).toBe(false);
  });

  test("DS-05.5 the field says who deleted what, as far as that is known", () => {
    const sentenceOf = (found: FoundObject) => objectGoneSentence(ordersTable, find(found));
    expect(sentenceOf({ state: "deleted", lastName: "orders", deletedBy: "Omar" })).toBe(
      "Omar deleted the table orders. Discuss the whole diagram?",
    );
    expect(sentenceOf({ state: "deleted", lastName: "orders", deletedBy: null })).toBe(
      "The table orders was deleted. Discuss the whole diagram?",
    );
    expect(sentenceOf({ state: "deleted", lastName: null, deletedBy: null })).toBe(
      "The table was deleted. Discuss the whole diagram?",
    );
    expect(sentenceOf({ state: "there", name: "orders" })).toBe(
      "The saved diagram did not have the table orders. Discuss the whole diagram?",
    );
  });

  test("DS-02.3 a note goes by its first line with text", () => {
    expect(noteName("\n  Prices are per day \nmore")).toBe("Prices are per day");
    expect(noteName(" \n")).toBe("Empty note");
  });
});

test("DS-02.3 times are relative first, and exact in the tooltip", () => {
  const now = new Date("2026-12-28T10:05:30Z");
  expect(describeMessageTime(writtenAt, now)).toBe("5 minutes ago");
  expect(describeMessageTime("2026-12-28T10:06:00Z", now)).toBe("now");
  expect(describeExactMessageTime(writtenAt)).toContain("2026");
  expect(describeExactMessageTime("no time")).toBe("no time");
});

test("DS-10.4 the count shows from 9,000 characters on, an emoji as one", () => {
  expect(shownCharacterCount("a".repeat(8_999))).toBeNull();
  expect(shownCharacterCount("a".repeat(9_000))).toBe(9_000);
  expect(shownCharacterCount("😀".repeat(8_999))).toBeNull();
  expect(shownCharacterCount("😀".repeat(9_001))).toBe(9_001);
});

test("DS-10.4 an empty text and one over 10,000 characters cannot be sent", () => {
  expect(canBeSent(" \n ")).toBe(false);
  expect(canBeSent("😀".repeat(10_000))).toBe(true);
  expect(canBeSent("a".repeat(10_001))).toBe(false);
});
