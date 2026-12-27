// The states of a private diagram's embed (SH-05.3, SH-05.6), with a fake window.
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { EmbeddedDiagramAnswer } from "#lib/server-api/embed-client.ts";

import { createEmbedTokenMessage } from "./embed-token-message.ts";
import { PrivateEmbed, windowCheckMilliseconds } from "./private-embed.svelte.ts";

const origin = "https://diagrams.example.com";
const signedOut = { kind: "signed_out", isWindowBlocked: false };

const opened: PrivateEmbed[] = [];
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const embed of opened.splice(0)) {
    embed.close();
  }
  vi.useRealTimers();
});

function createFakeWindow() {
  const fakeWindow = {
    closed: false,
    focus: vi.fn(),
    close: vi.fn(() => {
      fakeWindow.closed = true;
    }),
  };
  return fakeWindow;
}

function setUp() {
  const messageTarget = new EventTarget();
  const connectWindow = createFakeWindow();
  const openWindow = vi.fn((): ReturnType<typeof createFakeWindow> | null => connectWindow);
  const read = vi.fn(async (): Promise<EmbeddedDiagramAnswer> => ({ kind: "unchanged" }));
  const embed = new PrivateEmbed({ diagramId: "shop", origin, openWindow, read, messageTarget });
  opened.push(embed);
  embed.open();
  const post = (source: unknown, token = "secret") => {
    const data = createEmbedTokenMessage("shop", token);
    messageTarget.dispatchEvent(Object.assign(new Event("message"), { origin, source, data }));
  };
  return { embed, connectWindow, openWindow, read, post };
}

test("SH-05.3 Sign in opens the window, and its token shows the diagram and closes it", () => {
  const { embed, connectWindow, post } = setUp();
  expect(embed.state).toEqual(signedOut);
  embed.signIn();
  expect(embed.state).toEqual({ kind: "connecting" });
  post(connectWindow);
  expect(embed.state).toEqual({ kind: "connected", token: "secret" });
  expect(connectWindow.closed).toBe(true);
  vi.advanceTimersByTime(4 * windowCheckMilliseconds);
  expect(embed.state).toEqual({ kind: "connected", token: "secret" });
});

test("SH-05.4 a message from a window it did not open changes nothing", () => {
  const { embed, post } = setUp();
  post(createFakeWindow());
  expect(embed.state).toEqual(signedOut);
  embed.signIn();
  post(createFakeWindow());
  expect(embed.state).toEqual({ kind: "connecting" });
});

test("SH-05.3 a window closed without signing in leads back to Sign in, which opens another", () => {
  const { embed, connectWindow, openWindow, post } = setUp();
  embed.signIn();
  embed.signIn();
  expect(openWindow).toHaveBeenCalledTimes(1);
  expect(connectWindow.focus).toHaveBeenCalledTimes(1);
  connectWindow.close();
  vi.advanceTimersByTime(windowCheckMilliseconds);
  expect(embed.state).toEqual(signedOut);

  const secondWindow = createFakeWindow();
  openWindow.mockReturnValueOnce(secondWindow);
  embed.signIn();
  post(secondWindow);
  expect(embed.state).toEqual({ kind: "connected", token: "secret" });
});

test("SH-05.3 a browser that gives no window is told, and Sign in tries again", () => {
  const { embed, openWindow } = setUp();
  openWindow.mockReturnValueOnce(null);
  embed.signIn();
  expect(embed.state).toEqual({ kind: "signed_out", isWindowBlocked: true });
  embed.signIn();
  expect(embed.state).toEqual({ kind: "connecting" });
});

test("SH-05.6 a token that is over leads back to Sign in, and lost access is said", async () => {
  for (const [kind, state] of [
    ["signed_out", signedOut],
    ["no_access", { kind: "no_access" }],
  ] as const) {
    const { embed, read } = setUp();
    embed.takeToken("secret");
    read.mockResolvedValueOnce({ kind });
    expect(await embed.readDiagram("secret", 'W/"1"')).toEqual({ kind: "unchanged" });
    expect(read).toHaveBeenCalledWith("secret", 'W/"1"');
    expect(embed.state).toEqual(state);
  }
});

test("SH-05.6 a late answer to an earlier token does not end the new one", async () => {
  const { embed, read } = setUp();
  embed.takeToken("second");
  read.mockResolvedValueOnce({ kind: "signed_out" });
  await embed.readDiagram("first", null);
  expect(embed.state).toEqual({ kind: "connected", token: "second" });
});

test("SH-05.6 a failed check is passed on, and the token stays", async () => {
  const { embed, read } = setUp();
  embed.takeToken("secret");
  read.mockRejectedValueOnce(new Error("No answer."));
  await expect(embed.readDiagram("secret", null)).rejects.toThrow("No answer.");
  expect(embed.state).toEqual({ kind: "connected", token: "secret" });
});
