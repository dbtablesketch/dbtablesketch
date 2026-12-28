// Shared steps of the tests of live editing on the server build (RT-01 to RT-07): what a page sends
// over its connection, a connection whose answers wait, and a page without one.
import type { Browser, Page, Request } from "@playwright/test";

import { isOnlineShopAddress, openOnlineShop, pageInAnotherBrowser } from "./diagram-steps";
import { expect } from "./server-fixture";

/** The address of a diagram's live connection. */
const liveAddress = /\/api\/diagrams\/[^/]+\/live$/;

/** Every save of the whole online shop (`PUT`) the page sends from now on. */
export function recordWholeSaves(page: Page): Request[] {
  const saves: Request[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && isOnlineShopAddress(new URL(request.url()))) {
      saves.push(request);
    }
  });
  return saves;
}

/**
 * Gives every page of this browser no live connection, as behind a proxy that takes none, so the
 * editor saves whole diagrams (RT-07.7). It ends as one that is not tried again, so no test waits
 * for the three tries. Call it before the diagram is opened.
 */
export async function refuseLiveConnections(page: Page): Promise<void> {
  await page.context().routeWebSocket(liveAddress, (socket) => socket.close({ code: 1008 }));
}

/** `pageInAnotherBrowser` without a live connection. */
export async function pageInAnotherBrowserWithoutLive(
  browser: Browser,
  origin: string,
): Promise<Page> {
  const page = await pageInAnotherBrowser(browser, origin);
  await refuseLiveConnections(page);
  return page;
}

export type FollowedConnection = {
  /** The changes the page sent, as the messages say them. */
  sentBatches: Record<string, unknown>[];
  /** Keeps what the server says from the page from now on; what the page sends goes through. */
  holdAnswers: () => void;
  /** Gives the page what was kept, in order, and everything from then on. */
  releaseAnswers: () => void;
  /** Whether the server has let the page join. */
  hasJoined: () => boolean;
  /** Whether the server has answered every change so far, kept from the page or not. */
  hasEveryAnswer: () => boolean;
};

/** Follows the page's live connection. Call it before the diagram is opened. */
export async function followLiveConnection(page: Page): Promise<FollowedConnection> {
  const sentBatches: Record<string, unknown>[] = [];
  let heldAnswers: (() => void)[] | null = null;
  const answeredBatches = new Set<unknown>();
  let hasJoined = false;
  await page.routeWebSocket(liveAddress, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((text) => {
      const message = JSON.parse(String(text)) as Record<string, unknown>;
      if (message.type === "batch") {
        sentBatches.push(message);
      }
      server.send(text);
    });
    server.onMessage((text) => {
      const { type, batch_id: batchId } = JSON.parse(String(text)) as Record<string, unknown>;
      hasJoined ||= type === "joined";
      if (type === "batch" || type === "refused") {
        answeredBatches.add(batchId);
      }
      if (heldAnswers === null) {
        socket.send(text);
      } else {
        heldAnswers.push(() => socket.send(text));
      }
    });
  });
  return {
    sentBatches,
    hasJoined: () => hasJoined,
    hasEveryAnswer: () =>
      sentBatches.every(({ batch_id: batchId }) => answeredBatches.has(batchId)),
    holdAnswers: () => {
      heldAnswers ??= [];
    },
    releaseAnswers: () => {
      const answers = heldAnswers ?? [];
      heldAnswers = null;
      for (const giveAnswer of answers) {
        giveAnswer();
      }
    },
  };
}

/** `openShopForAdmin` with the connection followed. */
export async function openFollowedShopForAdmin(
  browser: Browser,
  origin: string,
): Promise<{ page: Page; connection: FollowedConnection }> {
  const page = await pageInAnotherBrowser(browser, origin);
  await page.setViewportSize({ width: 1600, height: 1000 });
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  return { page, connection };
}

export type FollowedEditor = {
  connection: FollowedConnection;
  change: () => Promise<void>;
};

/**
 * Both change the diagram at the same moment: neither page hears of the other's change before the
 * server has both, `first`'s before `second`'s.
 */
export async function changeAtTheSameMoment(
  first: FollowedEditor,
  second: FollowedEditor,
): Promise<void> {
  first.connection.holdAnswers();
  second.connection.holdAnswers();
  for (const { connection, change } of [first, second]) {
    const sentBefore = connection.sentBatches.length;
    await change();
    await expect.poll(() => connection.sentBatches.length).toBeGreaterThan(sentBefore);
    // Every batch has its answer, taken or refused, so the server has what was sent.
    await expect.poll(() => connection.hasEveryAnswer()).toBe(true);
  }
  first.connection.releaseAnswers();
  second.connection.releaseAnswers();
}

/** The online shop open for the admin in a browser of their own, beside the page's person. */
export async function openShopForAdmin(browser: Browser, origin: string): Promise<Page> {
  const page = await pageInAnotherBrowser(browser, origin);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openOnlineShop(page);
  return page;
}
