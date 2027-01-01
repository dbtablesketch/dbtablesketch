// The steps of finding the user docs in the command palette (NV-12), for the static build's spec and
// the server's.
import {
  expect,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";

import { isInMemoryUrl } from "./offline-pages";
import { paletteGroup, searchInPalette } from "./switch-diagram-pages";

/** The one file of the docs, with its hash. */
const docsFileName = /\/user-docs\.generated[^/]*\.json$/;

export const helpGroup = (page: Page): Locator => paletteGroup(page, "Help");

const palette = (page: Page): Locator => page.getByRole("dialog", { name: "Command palette" });

/** The pages of the docs that the palette lists, the best first. */
export const docsOptions = (page: Page): Locator =>
  palette(page).locator('[role="option"][data-palette-group="help"]');

/** The headings of the palette's groups, in order. */
export const groupHeadings = (page: Page): Locator =>
  palette(page).getByRole("listbox").locator('li[role="presentation"]');

export async function closePalette(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(palette(page)).toHaveCount(0);
}

export function isDocsFile(address: string): boolean {
  return docsFileName.test(new URL(address).pathname);
}

/** Everything the browser asks for from now on, in every tab (a live list). */
export function recordRequests(context: BrowserContext): Request[] {
  const requests: Request[] = [];
  context.on("request", (request) => {
    if (!isInMemoryUrl(request.url())) {
      requests.push(request);
    }
  });
  return requests;
}

export const docsFileRequests = (requests: Request[]): Request[] =>
  requests.filter((request) => isDocsFile(request.url()));

/** Answers for the website, which no test asks for. */
export async function answerForTheSite(context: BrowserContext, siteAddress: string) {
  await context.route(`${siteAddress}docs/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>The docs</title>" }),
  );
}

/** Does what opens a page of the docs, and closes the new tab once it is at the address. */
export async function expectDocsTab(page: Page, open: () => Promise<void>, address: string) {
  const opening = page.context().waitForEvent("page");
  await open();
  const docsTab = await opening;
  await expect(docsTab).toHaveURL(address);
  await docsTab.close();
  await page.bringToFront();
  await expect(palette(page)).toHaveCount(0);
}

/** Waits until the app has loaded what it loads by itself, so later requests are the palette's. */
export async function waitForQuietApp(page: Page): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await page.waitForLoadState("networkidle");
}

/**
 * Types a question letter by letter, twice, then goes on without a network: the docs' file is asked
 * for once, from the app's own address, and nothing that was typed is in any request (NV-12.4).
 */
export async function expectOneRequestForTheDocs(page: Page): Promise<Request[]> {
  const requests = recordRequests(page.context());
  await searchInPalette(page, "");
  await page.waitForTimeout(300);
  expect(docsFileRequests(requests)).toHaveLength(0);

  await page.keyboard.type("reset password");
  await expect(docsOptions(page).first()).toContainText("password");
  await closePalette(page);
  await searchInPalette(page, "postgres");
  await expect(docsOptions(page).first()).toContainText("PostgreSQL");
  await closePalette(page);

  await page.context().setOffline(true);
  await searchInPalette(page, "foreign key");
  await expect(docsOptions(page).first()).toContainText("Relationships");

  const appOrigin = new URL(page.url()).origin;
  expect(docsFileRequests(requests)).toHaveLength(1);
  for (const request of requests) {
    expect(new URL(request.url()).origin).toBe(appOrigin);
    expect(`${request.url()} ${request.postData() ?? ""}`).not.toMatch(
      /reset|password|postgres|foreign/i,
    );
  }
  return requests;
}

/** The file fails once: no Help group and no second try until the palette opens again (D4). */
export async function expectNewTryAtTheNextOpening(page: Page, tableName: string) {
  let tryCount = 0;
  await page.context().route(isDocsFileUrl, async (route) => {
    tryCount += 1;
    await (tryCount === 1 ? route.abort() : route.continue());
  });
  const failure = page.waitForEvent("requestfailed", (request) => isDocsFile(request.url()));
  await searchInPalette(page, tableName);
  await failure;
  await page.keyboard.type(" ");
  await page.keyboard.press("Backspace");
  await expect(paletteGroup(page, "Tables")).toBeVisible();
  await expect(helpGroup(page)).toHaveCount(0);
  expect(tryCount).toBe(1);
  await closePalette(page);

  await searchInPalette(page, tableName);
  await expect(helpGroup(page)).toBeVisible();
  expect(tryCount).toBe(2);
}

const isDocsFileUrl = (url: URL): boolean => isDocsFile(url.href);
