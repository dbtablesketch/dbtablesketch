// Which messages a private diagram's frame takes a token from (SH-05.4).
import { expect, test } from "vitest";

import { createEmbedTokenMessage, readEmbedToken } from "./embed-token-message.ts";

const connectWindow = {} as MessageEventSource;
const expected = { origin: "https://diagrams.example.com", connectWindow, diagramId: "shop" };
const message = {
  origin: expected.origin,
  source: connectWindow,
  data: createEmbedTokenMessage("shop", "secret") as unknown,
};

test("SH-05.4 the window's own message has the token", () => {
  expect(readEmbedToken(message, expected)).toBe("secret");
});

test.each([
  ["another origin", { ...message, origin: "https://other.example.com" }],
  ["another window", { ...message, source: {} as MessageEventSource }],
  ["a window already gone", { ...message, source: null }],
  ["another diagram", { ...message, data: createEmbedTokenMessage("blog", "secret") }],
  ["another type", { ...message, data: { type: "ready", diagramId: "shop", token: "secret" } }],
  ["an empty token", { ...message, data: createEmbedTokenMessage("shop", "") }],
  ["no token", { ...message, data: { type: "dbtablesketch:embed-token", diagramId: "shop" } }],
  ["a text", { ...message, data: "secret" }],
  ["nothing", { ...message, data: null }],
])("SH-05.4 a message with %s is not taken", (_name, otherMessage) => {
  expect(readEmbedToken(otherMessage, expected)).toBeNull();
});

test("SH-05.4 before the frame opened a window, no message is taken", () => {
  const withoutWindow = { ...expected, connectWindow: null };
  expect(readEmbedToken({ ...message, source: null }, withoutWindow)).toBeNull();
});
