// Steps of the tests about a diagram's HTML file (EX-14): it is exported, written to the disk and
// opened from there.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import type { Page, TestInfo } from "@playwright/test";

import { downloadBytes, openExportWithFormat } from "./export-images-pages";

/** Exports the whole open diagram in a format. */
export async function exportAs(page: Page, formatLabel: "HTML file" | "JSON"): Promise<Buffer> {
  return downloadBytes(page, await openExportWithFormat(page, formatLabel));
}

/** Writes the file to the disk and gives its `file://` address. */
export function putOnDisk(testInfo: TestInfo, html: Buffer): string {
  const filePath = testInfo.outputPath("diagram.dbts.html");
  writeFileSync(filePath, html);
  return pathToFileURL(filePath).href;
}

/**
 * Opens the file from the disk in a page of its own and lists what it asks for besides itself, and
 * what its policy refuses.
 */
export async function openFromDisk(page: Page, testInfo: TestInfo, html: Buffer) {
  const fileAddress = putOnDisk(testInfo, html);
  const filePage = await page.context().newPage();
  const requests: string[] = [];
  filePage.on("request", (request) => {
    if (request.url() !== fileAddress) {
      requests.push(request.url());
    }
  });
  await filePage.addInitScript(() => {
    const refused: string[] = [];
    Object.assign(globalThis, { refused });
    document.addEventListener("securitypolicyviolation", (event) => {
      refused.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  // The file may go on to the app before it has loaded.
  await filePage.goto(fileAddress, { waitUntil: "commit" });
  const refused = () =>
    filePage.evaluate(() => (globalThis as unknown as { refused: string[] }).refused);
  return { filePage, fileAddress, requests, refused };
}

/** The same without a network, where the file's page stays; the network is gone for `page` too. */
export async function openFromDiskOffline(page: Page, testInfo: TestInfo, html: Buffer) {
  await page.context().setOffline(true);
  return openFromDisk(page, testInfo, html);
}

/** A page that is no export of ours. */
export const otherHtmlFile = Buffer.from("<!doctype html><title>Orders</title><h1>Orders</h1>");

export const noDiagramInHtmlMessage = "This file holds no diagram.";

/** The page with what would run and load if the app drew it; see `watchForDrawnImages`. */
export function withPageAttacks(html: Buffer): Buffer {
  const attack =
    `<script>globalThis.hasImageRun = true;</script>` +
    `<img src="https://outside.example/picture.png" onerror="globalThis.hasImageRun = true">` +
    `<iframe src="https://outside.example/page.html"></iframe>`;
  return Buffer.from(html.toString("utf8").replace("<h1", `${attack}<h1`));
}
