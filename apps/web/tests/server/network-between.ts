// The network between a browser and the server under test, which a test takes away and gives back
// (RT-02.8), or reads what the browser sent from (AC-07.3). While it is gone nothing arrives and nobody is told: no connection is closed, as with a
// cable that is pulled out.
import { connect, createServer, type AddressInfo, type Socket } from "node:net";

export type NetworkBetween = {
  /** Where a browser reaches the server through it. */
  origin: string;
  lose: () => void;
  /** New connections go through again. The ones from before are dead, and their ends are told so. */
  comeBack: () => void;
  /** Everything the browser sent, a buffer for each connection. */
  sentBytes: () => Buffer[];
  close: () => Promise<void>;
};

export async function startNetworkBetween(serverOrigin: string): Promise<NetworkBetween> {
  const { hostname, port } = new URL(serverOrigin);
  const sockets = new Set<Socket>();
  const sentChunks: Buffer[][] = [];
  let isLost = false;
  const keep = (socket: Socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
  };
  const endAll = () => {
    for (const socket of sockets) {
      socket.destroy();
    }
  };
  // Not half open: the end of one side ends the other.
  const network = createServer((browserSide) => {
    keep(browserSide);
    const chunks: Buffer[] = [];
    sentChunks.push(chunks);
    browserSide.on("data", (bytes: Buffer) => chunks.push(bytes));
    if (isLost) {
      browserSide.pause();
      return;
    }
    const serverSide = connect(Number(port), hostname);
    keep(serverSide);
    const pass = (from: Socket, to: Socket) => {
      from.on("data", (bytes) => {
        if (!isLost) {
          to.write(bytes);
        }
      });
      from.once("close", () => {
        if (!isLost) {
          to.destroy();
        }
      });
    };
    pass(browserSide, serverSide);
    pass(serverSide, browserSide);
  });
  await new Promise<void>((resolve) => network.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(network.address() as AddressInfo).port}`,
    lose: () => {
      isLost = true;
    },
    comeBack: () => {
      endAll();
      isLost = false;
    },
    sentBytes: () => sentChunks.map((chunks) => Buffer.concat(chunks)),
    close: () =>
      new Promise((resolve) => {
        network.close(() => resolve());
        endAll();
      }),
  };
}
