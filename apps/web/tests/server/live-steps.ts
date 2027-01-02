// Shared steps of the tests of live editing on the server build (RT-01 to RT-07): what a page sends
// over its connection, a connection whose answers wait, and a page without one.
import type { Browser, Page, Request } from "@playwright/test";

import {
  browserDatabaseName,
  browserDatabaseVersion,
  storeNames,
} from "../../src/lib/storage/browser-database";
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
  /** Ends the connection as a lost network does, and lets no other one through. */
  loseNetwork: () => void;
  /** Lets connections through again, and has the browser say that it is online. */
  comeOnline: () => Promise<void>;
  /** Changes the next message the page joins with, or answers it in the server's place. */
  changeNextJoin: (change: JoinChange) => void;
  /** Whether what the server says of discussions is lost on its way to the page (RT-03.3). */
  dropDiscussions: (isDropping: boolean) => void;
  /** How many writes in discussions the page was not told of. */
  droppedDiscussionCount: () => number;
  /** Whether the server has let the page join. */
  hasJoined: () => boolean;
  /** Whether the server has answered every change so far, kept from the page or not. */
  hasEveryAnswer: () => boolean;
};

export type JoinChange = { appVersion: string } | { answer: Record<string, unknown> };

/** Follows the page's live connection. Call it before the diagram is opened. */
export async function followLiveConnection(page: Page): Promise<FollowedConnection> {
  const sentBatches: Record<string, unknown>[] = [];
  let heldAnswers: (() => void)[] | null = null;
  const answeredBatches = new Set<unknown>();
  let hasJoined = false;
  let isOffline = false;
  let isDroppingDiscussions = false;
  let droppedDiscussionCount = 0;
  let joinChange: JoinChange | null = null;
  let endConnection = () => {};
  await page.routeWebSocket(liveAddress, (socket) => {
    if (isOffline) {
      // The page's own code for a lost network cannot be given; it comes back after this one too.
      void socket.close({ code: 1001 });
      return;
    }
    const server = socket.connectToServer();
    endConnection = () => {
      void server.close();
      void socket.close({ code: 1001 });
    };
    socket.onMessage((text) => {
      const message = JSON.parse(String(text)) as Record<string, unknown>;
      if (message.type === "join" && joinChange !== null) {
        const change = joinChange;
        joinChange = null;
        if ("answer" in change) {
          socket.send(JSON.stringify(change.answer));
        } else {
          server.send(JSON.stringify({ ...message, app_version: change.appVersion }));
        }
        return;
      }
      if (message.type === "batch") {
        sentBatches.push(message);
      }
      server.send(text);
    });
    server.onMessage((text) => {
      const { type, batch_id: batchId } = JSON.parse(String(text)) as Record<string, unknown>;
      hasJoined ||= type === "joined";
      if (isDroppingDiscussions && String(type).startsWith("discussion")) {
        // Told of what somebody has read is not told of a write.
        droppedDiscussionCount += type === "discussion" ? 1 : 0;
        return;
      }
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
    loseNetwork: () => {
      isOffline = true;
      endConnection();
    },
    comeOnline: async () => {
      isOffline = false;
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
    },
    changeNextJoin: (change) => {
      joinChange = change;
    },
    dropDiscussions: (isDropping) => {
      isDroppingDiscussions = isDropping;
    },
    droppedDiscussionCount: () => droppedDiscussionCount,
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

type KeptInBrowser = { changes: unknown[]; unsentCode: { changes: { insert: string }[] } | null };

/** What the drafts in this browser have that the server had not confirmed. */
function readKept(page: Page): Promise<KeptInBrowser[]> {
  return page.evaluate(
    async ({ databaseName, databaseVersion, storeName }) => {
      const answerOf = <Answer>(request: IDBRequest<Answer>) =>
        new Promise<Answer>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const database = await answerOf(indexedDB.open(databaseName, databaseVersion));
      const drafts = (await answerOf(
        database.transaction(storeName).objectStore(storeName).getAll(),
      )) as { kept?: KeptInBrowser }[];
      database.close();
      return drafts.flatMap(({ kept }) => (kept === undefined ? [] : [kept]));
    },
    {
      databaseName: browserDatabaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.recoveryDrafts,
    },
  );
}

/** How many changes that the server had not confirmed the drafts in this browser have. */
export async function keptChangeCount(page: Page): Promise<number> {
  const drafts = await readKept(page);
  return drafts.reduce((count, { changes }) => count + changes.length, 0);
}

/** The typed code in those drafts that is in no change. */
export async function keptCode(page: Page): Promise<string> {
  const drafts = await readKept(page);
  const changes = drafts.flatMap(({ unsentCode }) => unsentCode?.changes ?? []);
  return changes.map(({ insert }) => insert).join("");
}
