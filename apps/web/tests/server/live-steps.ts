// Shared steps of the tests of live editing on the server build (RT-01 to RT-07): what a page sends
// over its connection, a connection whose answers wait, and a page without one.
import type { Browser, Page, Request } from "@playwright/test";

import { isOnlineShopAddress, openOnlineShop, pageInAnotherBrowser } from "./diagram-steps";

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
};

/** Follows the page's live connection. Call it before the diagram is opened. */
export async function followLiveConnection(page: Page): Promise<FollowedConnection> {
  const sentBatches: Record<string, unknown>[] = [];
  let heldAnswers: (() => void)[] | null = null;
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
      if (heldAnswers === null) {
        socket.send(text);
      } else {
        heldAnswers.push(() => socket.send(text));
      }
    });
  });
  return {
    sentBatches,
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

/** The online shop open for the admin in a browser of their own, beside the page's person. */
export async function openShopForAdmin(browser: Browser, origin: string): Promise<Page> {
  const page = await pageInAnotherBrowser(browser, origin);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openOnlineShop(page);
  return page;
}
