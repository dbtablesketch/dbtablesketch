// What is told of the person's place, and how often (RT-02.2, RT-02.7).
import type { LivePosition } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { fakeTimer } from "#lib/features/live/live-session-steps.ts";

import { stillPointerMilliseconds } from "./people-here.svelte.ts";
import { PresenceSender, sendEveryMilliseconds } from "./presence-sender.ts";
import { mostSelectedIds, mostSelectionBytes, selectionToSend } from "./sent-selection.ts";

function senderWith({ isSomebodyHere = true } = {}) {
  const timer = fakeTimer();
  const sent: LivePosition[] = [];
  const place = { selection: [] as string[] };
  const sender = new PresenceSender({
    readPosition: (pointer) => ({
      cursor: pointer && { x: pointer.clientX, y: pointer.clientY },
      selection: [...place.selection],
      code_selection: null,
      code_revision: null,
      view: null,
      place: "canvas",
      is_presenting: false,
      following: null,
    }),
    send: (position) => sent.push(position),
    timers: timer,
  });
  sender.setSomebodyHere(isSomebodyHere);
  timer.advance(0);
  return { sender, timer, sent, place };
}

describe("sending", () => {
  test("RT-02.7 a pointer that moves all the time is told at most 10 times a second, the last place always", () => {
    const { sender, timer, sent } = senderWith();
    for (let moved = 1; moved <= 100; moved += 1) {
      sender.movePointer({ clientX: moved, clientY: 0 });
      timer.advance(10);
    }
    expect(sent.length).toBeGreaterThanOrEqual(9);
    expect(sent.length).toBeLessThanOrEqual(11);
    timer.advance(sendEveryMilliseconds);
    expect(sent.at(-1)?.cursor).toEqual({ x: 100, y: 0 });
  });

  test("nothing is sent while nothing changed", () => {
    const { sender, timer, sent } = senderWith();
    expect(sent).toEqual([]);
    sender.movePointer({ clientX: 1, clientY: 1 });
    timer.advance(0);
    sender.noteChange();
    sender.movePointer({ clientX: 1, clientY: 1 });
    timer.advance(sendEveryMilliseconds);
    expect(sent).toHaveLength(1);
  });

  test("RT-02.7 nothing is sent to nobody, and whoever comes is told at once", () => {
    const { sender, timer, sent, place } = senderWith({ isSomebodyHere: false });
    place.selection = ["users"];
    sender.movePointer({ clientX: 1, clientY: 1 });
    timer.advance(sendEveryMilliseconds);
    expect(sent).toEqual([]);
    sender.setSomebodyHere(true);
    timer.advance(0);
    expect(sent).toMatchObject([{ cursor: { x: 1, y: 1 }, selection: ["users"] }]);
    // The last one leaves before the next place is due.
    sender.movePointer({ clientX: 2, clientY: 2 });
    sender.setSomebodyHere(false);
    timer.advance(sendEveryMilliseconds);
    expect(sent).toHaveLength(1);
  });

  test("a new connection is told the same place again", () => {
    const { sender, timer, sent, place } = senderWith();
    place.selection = ["users"];
    sender.noteChange();
    timer.advance(0);
    sender.setSomebodyHere(false);
    sender.startAnew();
    sender.setSomebodyHere(true);
    timer.advance(sendEveryMilliseconds);
    expect(sent.map(({ selection }) => selection)).toEqual([["users"], ["users"]]);
  });
});

describe("a pointer that is gone", () => {
  test("RT-02.2 is told once after 30 seconds without a move", () => {
    const { sender, timer, sent } = senderWith();
    sender.movePointer({ clientX: 1, clientY: 1 });
    timer.advance(0);
    timer.advance(stillPointerMilliseconds);
    timer.advance(0);
    expect(sent.map(({ cursor }) => cursor)).toEqual([{ x: 1, y: 1 }, null]);
    timer.advance(stillPointerMilliseconds);
    expect(sent).toHaveLength(2);
  });

  test("RT-02.2 is told once when it leaves the canvas", () => {
    const { sender, timer, sent } = senderWith();
    sender.movePointer({ clientX: 1, clientY: 1 });
    timer.advance(0);
    sender.movePointer(null);
    sender.movePointer(null);
    timer.advance(sendEveryMilliseconds);
    expect(sent.map(({ cursor }) => cursor)).toEqual([{ x: 1, y: 1 }, null]);
    expect(timer.nextDelay).toBeNull();
  });
});

describe("the selection that is told", () => {
  const nothing = { selectedIds: [], selectedColumnId: null, selectedRelationshipId: null };

  test("RT-02.3 a column goes along with its table", () => {
    expect(
      selectionToSend({ ...nothing, selectedIds: ["users"], selectedColumnId: "users.email" }),
    ).toEqual(["users.email", "users"]);
    expect(selectionToSend({ ...nothing, selectedRelationshipId: "line" })).toEqual(["line"]);
    expect(selectionToSend(nothing)).toEqual([]);
  });

  test("of too large a selection the first ids are told, within what the server takes", () => {
    const longIds = Array.from({ length: 2_000 }, () => crypto.randomUUID());
    const told = selectionToSend({ ...nothing, selectedIds: longIds });
    expect(told).toEqual(longIds.slice(0, told.length));
    expect(told.length).toBeGreaterThan(300);
    expect(JSON.stringify(told).length).toBeLessThanOrEqual(mostSelectionBytes + 1);
    const shortIds = longIds.map((_id, position) => `t${position}`);
    expect(selectionToSend({ ...nothing, selectedIds: shortIds })).toHaveLength(mostSelectedIds);
  });
});
