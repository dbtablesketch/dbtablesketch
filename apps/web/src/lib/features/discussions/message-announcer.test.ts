import { expect, test } from "vitest";

import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";

import { HandClock } from "./discussions-under-test.ts";
import { gatheringMilliseconds, MessageAnnouncer } from "./message-announcer.ts";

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
  mentions: [],
  createdAt: "2026-12-28T10:00:00Z",
  editedAt: null,
});

/** An announcer for Ada, and what it has told. */
function startAnnouncer() {
  const told: string[] = [];
  const clock = new HandClock();
  const announcer = new MessageAnnouncer((sentence) => told.push(sentence), clock.runLater);
  return { announcer, clock, told };
}

test("DS-02.7 a message that comes in is told once, with who wrote it and without the marks", () => {
  const { announcer, clock, told } = startAnnouncer();
  const first = messageOf(1, omar, "Why two totals?");
  announcer.take([first], ada.id);
  const messages = [first, messageOf(2, omar, "One is a **copy**.")];
  announcer.take(messages, ada.id);
  announcer.take(messages, ada.id);
  clock.setForward(gatheringMilliseconds);
  expect(told).toEqual(["Omar: One is a copy."]);
  clock.setForward(gatheringMilliseconds);
  expect(told).toHaveLength(1);
});

test("RT-03.4 several messages that come in one after the other are one sentence", () => {
  const { announcer, clock, told } = startAnnouncer();
  announcer.take([], ada.id);
  const messages = [
    messageOf(1, omar, "One"),
    messageOf(2, null, "From an account that is gone"),
    messageOf(3, omar, "Three"),
  ];
  announcer.take(messages.slice(0, 1), ada.id);
  clock.setForward(gatheringMilliseconds - 1);
  announcer.take(messages, ada.id);
  expect(told).toEqual([]);
  clock.setForward(1);
  expect(told).toEqual(["3 new messages"]);
  announcer.take([...messages, messageOf(4, null, "Four")], ada.id);
  clock.setForward(gatheringMilliseconds);
  expect(told).toEqual(["3 new messages", "Deleted account: Four"]);
});

test("DS-02.7 an own message is told as sent at once, beside those of others", () => {
  const { announcer, clock, told } = startAnnouncer();
  announcer.take([], ada.id);
  announcer.take([messageOf(1, omar, "His"), messageOf(2, ada, "Mine")], ada.id);
  expect(told).toEqual(["Message sent"]);
  clock.setForward(gatheringMilliseconds);
  expect(told).toEqual(["Message sent", "Omar: His"]);
});

test("DS-02.7 older messages and deleted ones are not told, and nothing once the thread is left", () => {
  const { announcer, clock, told } = startAnnouncer();
  const older = messageOf(4, omar, "Older");
  const newest = messageOf(5, omar, "Newest");
  announcer.take([newest], ada.id);
  announcer.take([older, newest], ada.id);
  announcer.take([older], ada.id);
  announcer.take([older, newest], ada.id);
  announcer.take([newest, messageOf(6, omar, null)], ada.id);
  announcer.take([newest, messageOf(7, omar, "Too late")], ada.id);
  announcer.stop();
  clock.setForward(gatheringMilliseconds);
  expect(told).toEqual([]);
});
