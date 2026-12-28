// A proxy in front of the server under test, as a company's old one: it takes every request and answers
// one that asks for a WebSocket with an error (RT-07.7), until the test lets those through too.
import { createServer, request as sendRequest } from "node:http";
import { connect, type AddressInfo } from "node:net";
import type { Duplex } from "node:stream";

export type ProxyWithoutSockets = {
  origin: string;
  /** How many live connections it has refused. */
  refusedCount: () => number;
  letSocketsThrough: () => void;
  close: () => Promise<void>;
};

export async function startProxyWithoutSockets(serverOrigin: string): Promise<ProxyWithoutSockets> {
  const { hostname, port } = new URL(serverOrigin);
  let refusedCount = 0;
  let isTakingSockets = false;
  const sockets = new Set<Duplex>();
  // The headers go on as they are, so the server sees the address that the browser asked for.
  const proxy = createServer((request, response) => {
    const { url: path, method, headers } = request;
    const forwarded = sendRequest({ hostname, port, path, method, headers }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    });
    forwarded.once("error", () => response.destroy());
    response.once("close", () => forwarded.destroy());
    request.pipe(forwarded);
  });
  proxy.on("upgrade", (request, socket: Duplex, firstBytes: Buffer) => {
    socket.once("error", () => socket.destroy());
    if (!isTakingSockets) {
      refusedCount += 1;
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const server = connect(Number(port), hostname, () => {
      const headerLines = Object.entries(request.headers).map(
        ([name, value]) => `${name}: ${String(value)}\r\n`,
      );
      server.write(`${request.method} ${request.url} HTTP/1.1\r\n${headerLines.join("")}\r\n`);
      server.write(firstBytes);
      server.pipe(socket);
      socket.pipe(server);
    });
    server.once("error", () => socket.destroy());
    socket.once("close", () => server.destroy());
    sockets.add(socket);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`,
    refusedCount: () => refusedCount,
    letSocketsThrough: () => {
      isTakingSockets = true;
    },
    close: () =>
      new Promise((resolve) => {
        proxy.close(() => resolve());
        proxy.closeAllConnections();
        for (const socket of sockets) {
          socket.destroy();
        }
      }),
  };
}
