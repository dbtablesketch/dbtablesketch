// The reader of event streams, with bodies cut at every byte.
import { expect, test } from "vitest";

import { readEventData } from "./event-stream.ts";

const encoder = new TextEncoder();

function bodyOf(pieces: readonly Uint8Array[], onCancel?: () => void): ReadableStream<Uint8Array> {
  const waiting = [...pieces];
  return new ReadableStream({
    pull(controller) {
      const piece = waiting.shift();
      if (piece === undefined) {
        controller.close();
      } else {
        controller.enqueue(piece);
      }
    },
    cancel: onCancel,
  });
}

async function allOf(body: ReadableStream<Uint8Array>): Promise<string[]> {
  const eventData: string[] = [];
  for await (const data of readEventData(body)) {
    eventData.push(data);
  }
  return eventData;
}

const stream = encoder.encode(':\n\ndata: {"text":"Größe 表 🐘"}\n\n:\n\ndata: second\n\n');
const wholeEvents = ['{"text":"Größe 表 🐘"}', "second"];

test("AI-11.9 an event is whole wherever the pieces of the stream end, also inside a character", async () => {
  for (let cut = 0; cut <= stream.length; cut++) {
    expect(await allOf(bodyOf([stream.slice(0, cut), stream.slice(cut)])), `at ${cut}`).toEqual(
      wholeEvents,
    );
  }
  expect(await allOf(bodyOf(Array.from(stream, (byte) => Uint8Array.of(byte))))).toEqual(
    wholeEvents,
  );
});

test("AI-03.5 an event that did not come whole is none", async () => {
  // One byte less, and the empty line behind the second event is not there.
  expect(await allOf(bodyOf([stream.slice(0, -1)]))).toEqual(wholeEvents.slice(0, 1));
});

test("lines can end with CR LF, and data can have several lines", async () => {
  const body = bodyOf([encoder.encode("event: any\r\ndata: one\r\ndata:two\r\n\r\n")]);
  expect(await allOf(body)).toEqual(["one\ntwo"]);
});

test("AI-07.5 whoever stops reading closes the stream", async () => {
  let isCancelled = false;
  const pieces = [encoder.encode("data: one\n\n"), encoder.encode("data: two\n\n")];
  const body = bodyOf(pieces, () => {
    isCancelled = true;
  });
  for await (const data of readEventData(body)) {
    expect(data).toBe("one");
    break;
  }
  expect(isCancelled).toBe(true);
});
