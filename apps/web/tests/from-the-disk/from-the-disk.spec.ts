// What a browser does with an HTML file from the disk (EX-14.2, EX-14.4, EX-14.6): each question is
// a test of its own, so one "no" hides no other answer.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";

import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { pageWithPolicy } from "./disk-page";

const hashLength = 64_000;
const markerWord = "zebra-marker";

/** Base64url letters that differ along the way, so a cut or a changed place shows. */
function longData(): string {
  let data = markerWord;
  for (let index = 0; data.length < hashLength; index += 1) {
    data += `${index.toString(36)}_`;
  }
  return data.slice(0, hashLength);
}

async function openFromDisk(page: Page, testInfo: TestInfo, html: string): Promise<void> {
  const filePath = testInfo.outputPath("diagram.dbts.html");
  writeFileSync(filePath, html);
  await page.goto(pathToFileURL(filePath).href, { waitUntil: "commit" });
}

/** An app on localhost that notes what it is asked for. */
async function startApp(): Promise<{ server: Server; address: string; requests: string[] }> {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(`${request.url} ${JSON.stringify(request.headers)}`);
    response.setHeader("content-type", "text/html");
    response.end("<!doctype html><title>The app</title>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { server, address: `http://localhost:${port}/`, requests };
}

test("a script allowed by its hash runs from file://, and no other does", async ({
  page,
}, testInfo) => {
  const script = 'document.getElementById("result").textContent = "The allowed script ran";';
  const refused = 'document.title = "The refused script ran";';
  await openFromDisk(page, testInfo, pageWithPolicy(script, refused));
  await expect(page.locator("#result")).toHaveText("The allowed script ran");
  await expect(page).toHaveTitle("From the disk");
});

for (const length of [10, hashLength]) {
  test(`location.replace leads to the app with a hash of ${length} characters, whole`, async ({
    page,
  }, testInfo) => {
    const { server, address, requests } = await startApp();
    try {
      const hash = `#snapshot=${longData().slice(0, length)}`;
      await openFromDisk(
        page,
        testInfo,
        pageWithPolicy(`location.replace(${JSON.stringify(address + hash)});`),
      );
      await expect(page).toHaveTitle("The app");
      const arrived = await page.evaluate(() => location.hash);
      expect(arrived.length).toBe(hash.length);
      expect(arrived === hash).toBe(true);
      expect(requests.length).toBeGreaterThan(0);
      expect(requests.join("\n")).not.toContain(markerWord.slice(0, 8));
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
}

test("a packed text is unpacked and downloaded from a blob: address on a click", async ({
  page,
}, testInfo) => {
  const text = `{"name":"${markerWord}"}`;
  const packed = Buffer.from(
    await new Response(
      new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer(),
  ).toString("base64");
  const script = `
    const button = document.createElement("button");
    button.textContent = "Save the diagram";
    button.onclick = async () => {
      const bytes = Uint8Array.from(atob("${packed}"), (letter) => letter.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await new Response(stream).blob());
      link.download = "shop.dbts.json";
      document.body.append(link);
      link.click();
    };
    document.body.append(button);`;
  await openFromDisk(page, testInfo, pageWithPolicy(script));
  const downloadPromise = page.waitForEvent("download", { timeout: 15_000 });
  await page.getByRole("button", { name: "Save the diagram" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("shop.dbts.json");
  expect(readFileSync(await download.path(), "utf8")).toBe(text);
});
