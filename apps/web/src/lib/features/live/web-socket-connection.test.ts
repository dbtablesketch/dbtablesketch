// The WebSocket adapter over a socket that the test plays: the address, the messages, and which
// socket's events count.
import { describe, expect, test } from "vitest";

import type { LiveServerMessage } from "@dbtablesketch/core-protocol";

import { closeCodes } from "./live-connection.ts";
import { liveAddress, WebSocketConnection } from "./web-socket-connection.ts";

class PlayedSocket extends EventTarget {
  readyState: number = WebSocket.CONNECTING;
  readonly sentTexts: string[] = [];
  bufferedAmount = 0;
  isClosed = false;

  constructor(readonly address: string) {
    super();
  }

  send(text: string): void {
    this.sentTexts.push(text);
  }

  close(): void {
    this.isClosed = true;
  }

  accept(): void {
    this.readyState = WebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  tell(data: unknown): void {
    this.dispatchEvent(Object.assign(new Event("message"), { data }));
  }

  end(code: number, reason = ""): void {
    this.readyState = WebSocket.CLOSED;
    this.dispatchEvent(Object.assign(new Event("close"), { code, reason }));
  }
}

function connectionWithPlayedSockets() {
  const sockets: PlayedSocket[] = [];
  const heard: unknown[] = [];
  const connection = new WebSocketConnection({
    pageAddress: "https://diagrams.example.com/d/shop",
    makeSocket: (address) => {
      const socket = new PlayedSocket(address);
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
  });
  const listeners = {
    opened: () => heard.push("opened"),
    received: (message: LiveServerMessage) => heard.push(message),
    closed: (code: number, text: string) => heard.push(text === "" ? code : `${code} ${text}`),
  };
  return { connection, listeners, sockets, heard };
}

const joinMessage = { type: "join", revision: 4, app_version: "0.3.0" } as const;

describe("the live connection over a WebSocket", () => {
  test("the address is the page's server, encrypted as the page is", () => {
    expect(liveAddress("https://diagrams.example.com/d/shop?view=code", "shop")).toBe(
      "wss://diagrams.example.com/api/diagrams/shop/live",
    );
    expect(liveAddress("http://localhost:8080/", "a/b")).toBe(
      "ws://localhost:8080/api/diagrams/a%2Fb/live",
    );
  });

  test("messages go as JSON once it is open, and what comes in is read", () => {
    const { connection, listeners, sockets, heard } = connectionWithPlayedSockets();
    connection.open("shop", listeners);
    const socket = sockets[0]!;
    connection.send(joinMessage);
    expect(socket.sentTexts).toEqual([]);

    socket.accept();
    const length = connection.send(joinMessage);
    socket.tell('{"type":"access","access":"view"}');
    socket.end(closeCodes.serverStops);

    expect(socket.sentTexts).toEqual([JSON.stringify(joinMessage)]);
    expect(length).toBe(socket.sentTexts[0]!.length);
    expect(heard).toEqual(["opened", { type: "access", access: "view" }, 1001]);
  });

  test("a message that cannot be read ends the connection as the server would", () => {
    for (const unreadable of ["{", "null", "[]", '{"access":"view"}', new ArrayBuffer(2)]) {
      const { connection, listeners, sockets, heard } = connectionWithPlayedSockets();
      connection.open("shop", listeners);
      sockets[0]!.accept();
      sockets[0]!.tell(unreadable);
      expect(heard).toEqual(["opened", closeCodes.unreadableMessage]);
      expect(sockets[0]!.isClosed).toBe(true);
    }
  });

  test("RT-04.3 what the server says beside the code is heard too", () => {
    const { connection, listeners, sockets, heard } = connectionWithPlayedSockets();
    connection.open("shop", listeners);
    sockets[0]!.end(closeCodes.diagramMissing, "deleted");
    expect(heard).toEqual(["4404 deleted"]);
  });

  test("nothing is heard of a connection that was closed here or followed by another", () => {
    const { connection, listeners, sockets, heard } = connectionWithPlayedSockets();
    connection.open("shop", listeners);
    connection.open("shop", listeners);
    expect(sockets[0]!.isClosed).toBe(true);
    sockets[0]!.accept();
    sockets[0]!.tell('{"type":"reload_needed"}');
    sockets[0]!.end(1006);
    connection.close();
    sockets[1]!.accept();
    sockets[1]!.end(1000);
    expect(heard).toEqual([]);
  });
});

test("RT-09.7 is behind while the browser holds what was sent, and not without a socket", () => {
  const { connection, listeners, sockets } = connectionWithPlayedSockets();
  expect(connection.isBehind).toBe(false);
  connection.open("shop", listeners);
  expect(connection.isBehind).toBe(false);
  sockets[0]!.bufferedAmount = 12;
  expect(connection.isBehind).toBe(true);
  connection.close();
  expect(connection.isBehind).toBe(false);
});
