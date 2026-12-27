// Shared steps of the tests that read a mail: a mail server for each test, turning email on, and the
// links of a mail. No message of an assertion prints a link.
import type { APIRequestContext, Page } from "@playwright/test";

import { type FakeMailServer, plainTextOf, startFakeMailServer } from "./fake-mail-server";
import { expect, test as serverTest } from "./server-fixture";

/** Each test's own mail server, which its server sends to once `turnEmailOn` ran. */
export const mailTest = serverTest.extend<{ mailServer: FakeMailServer }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures from this pattern
  mailServer: async ({}, use) => {
    const mailServer = await startFakeMailServer();
    await use(mailServer);
    await mailServer.close();
  },
});

/** Turns email on as the admin, whose cookie `request` holds. */
export async function turnEmailOn(
  request: APIRequestContext,
  { port }: { port: number },
): Promise<void> {
  const saved = await request.put("/api/instance/email", {
    data: {
      enabled: true,
      host: "127.0.0.1",
      port,
      security: "none",
      sender_address: "diagrams@example.com",
    },
  });
  expect(saved.status()).toBe(200);
}

/** The newest mail's first link to a page of this path, once `mailCount` mails have come. */
export async function linkOfMail(
  mailServer: FakeMailServer,
  mailCount = 1,
  pagePath = "/",
): Promise<string> {
  await expect.poll(() => mailServer.mails.length).toBe(mailCount);
  const links = plainTextOf(mailServer.mails.at(-1) ?? "").match(/https?:\/\/\S+/g) ?? [];
  const link = links.find((address) => new URL(address).pathname.startsWith(pagePath));
  if (link === undefined) {
    throw new Error("the mail has no such link");
  }
  return link;
}

/** Every address, `Referer` and `Origin` the page's requests held from now on. */
export function recordRequests(page: Page): string[] {
  const addresses: string[] = [];
  page.on("request", (request) => {
    const { referer = "", origin = "" } = request.headers();
    addresses.push(request.url(), referer, origin);
  });
  return addresses;
}
