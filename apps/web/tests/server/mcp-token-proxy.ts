// A small proxy that adds the token to every request, for programs that cannot send one themselves.
import { createServer, request as forwardRequest } from "node:http";
import type { AddressInfo } from "node:net";

export type TokenProxy = {
  /** Where the proxy answers, such as `http://127.0.0.1:52412`. */
  origin: string;
  close: () => Promise<void>;
};

/** The headers for the server: its own address where the proxy's stands, every other one as it came. */
function forwardedHeaders(
  rawHeaders: readonly string[],
  proxyHost: string,
  serverHost: string,
  tokenText: string,
): string[] {
  const headers = rawHeaders.map((text, index) => {
    const headerName = index % 2 === 1 ? rawHeaders[index - 1]?.toLowerCase() : undefined;
    if (headerName === "host" && text === proxyHost) {
      return serverHost;
    }
    if (headerName === "origin" && text === `http://${proxyHost}`) {
      return `http://${serverHost}`;
    }
    return text;
  });
  return [...headers, "Authorization", `Bearer ${tokenText}`];
}

/** Starts the proxy in front of the server on a free port. */
export async function startTokenProxy(
  serverOrigin: string,
  tokenText: string,
): Promise<TokenProxy> {
  const serverHost = new URL(serverOrigin).host;
  let proxyHost = "";
  const proxy = createServer((incoming, answer) => {
    const forwarded = forwardRequest(
      `${serverOrigin}${incoming.url ?? "/"}`,
      {
        method: incoming.method,
        headers: forwardedHeaders(incoming.rawHeaders, proxyHost, serverHost, tokenText),
      },
      (serverAnswer) => {
        answer.writeHead(serverAnswer.statusCode ?? 502, serverAnswer.rawHeaders);
        serverAnswer.pipe(answer);
      },
    );
    forwarded.on("error", (error) => answer.destroy(error));
    incoming.pipe(forwarded);
  });
  await new Promise<void>((resolve, reject) => {
    proxy.once("error", reject);
    proxy.listen(0, "127.0.0.1", resolve);
  });
  proxyHost = `127.0.0.1:${(proxy.address() as AddressInfo).port}`;
  return {
    origin: `http://${proxyHost}`,
    close: () =>
      new Promise((resolve) => {
        proxy.close(() => resolve());
        proxy.closeAllConnections();
      }),
  };
}
