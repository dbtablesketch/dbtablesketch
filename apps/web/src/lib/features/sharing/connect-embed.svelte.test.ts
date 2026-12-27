// The window of a private embed (SH-05.3, SH-05.4): what it posts, to whom, and when it stays.
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { closeAfterMilliseconds, ConnectEmbed } from "./connect-embed.svelte.ts";

const origin = "https://diagrams.example.com";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setUp({ hasOpener = true, diagramId = "shop" as string | null } = {}) {
  const postMessage = vi.fn();
  const createToken = vi.fn(async () => "secret");
  const goToSignIn = vi.fn();
  const closeWindow = vi.fn();
  const connection = new ConnectEmbed({
    diagramId,
    origin,
    opener: hasOpener ? { postMessage } : null,
    createToken,
    goToSignIn,
    closeWindow,
  });
  return { connection, postMessage, createToken, goToSignIn, closeWindow };
}

test("SH-05.4 the token is posted to its own origin only, and the window closes", async () => {
  const { connection, postMessage, closeWindow } = setUp();
  await connection.connect();
  expect(postMessage.mock.calls).toEqual([
    [{ type: "dbtablesketch:embed-token", diagramId: "shop", token: "secret" }, origin],
  ]);
  expect(connection.state).toEqual({ kind: "connected" });
  expect(closeWindow).not.toHaveBeenCalled();
  vi.advanceTimersByTime(closeAfterMilliseconds);
  expect(closeWindow).toHaveBeenCalledTimes(1);
});

test("SH-05.4 opened by itself or for no diagram, it makes no token", async () => {
  for (const details of [{ hasOpener: false }, { diagramId: null }, { diagramId: "" }]) {
    const { connection, createToken } = setUp(details);
    await connection.connect();
    expect(connection.state).toEqual({ kind: "opened_alone" });
    expect(createToken).not.toHaveBeenCalled();
  }
});

test("SH-05.3 without access, or without an answer, it says so and stays", async () => {
  for (const [code, state] of [
    ["not_found", { kind: "no_access" }],
    ["unreachable", { kind: "not_connected", reason: "Refused." }],
  ] as const) {
    const { connection, postMessage, createToken, closeWindow } = setUp();
    createToken.mockRejectedValueOnce(
      new AuthRequestError({ code, message: "Refused.", status: 0 }),
    );
    await connection.connect();
    vi.advanceTimersByTime(10 * closeAfterMilliseconds);
    expect(connection.state).toEqual(state);
    expect(postMessage).not.toHaveBeenCalled();
    expect(closeWindow).not.toHaveBeenCalled();
  }
});

test("SH-05.3 a session that has just ended leads to the sign-in page", async () => {
  const { connection, createToken, goToSignIn } = setUp();
  createToken.mockRejectedValueOnce(
    new AuthRequestError({ code: "unauthenticated", message: "", status: 401 }),
  );
  await connection.connect();
  expect(goToSignIn).toHaveBeenCalledTimes(1);
});
