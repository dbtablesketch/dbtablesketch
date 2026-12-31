// A diagram's HTML file, written by the editor (EX-14.1, EX-14.6): what the dialog says, what is in the
// file, that exporting asks the network for nothing, and that nothing a diagram has in it runs when the
// file is opened from the disk. Its dialog on a server is in `tests/server/export-html-file.spec.ts`.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { openSample } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import { downloadBytes, openExportWithFormat } from "./export-images-pages";
import { isInMemoryUrl } from "./offline-pages";

const appAddress = `${appOrigin}${basePath}/`;
const attack = `</script></template></title><img src="https://outside.example/x.png" onerror="globalThis.hasFileRun = true">'"`;

/** Exports the open diagram in a format. */
async function exportAs(page: Page, formatLabel: "HTML file" | "JSON"): Promise<Buffer> {
  return downloadBytes(page, await openExportWithFormat(page, formatLabel));
}

/** Two tables with the attack in every name and comment. */
function attackingDiagram(): { id: string; text: string } {
  const generated = generateDiagram(2, { name: attack, groupSize: 2, noteEvery: 1 });
  const diagram = JSON.parse(generated.text) as {
    description: string;
    schema: {
      tables: { name: string; comment: string; columns: { name: string; comment: string }[] }[];
    };
  };
  diagram.description = attack;
  diagram.schema.tables.forEach((table, tableIndex) => {
    table.name = `${attack}${tableIndex}`;
    table.comment = attack;
    table.columns.forEach((column, columnIndex) => {
      column.name = `${attack}${columnIndex}`;
      column.comment = attack;
    });
  });
  return { id: generated.id, text: JSON.stringify(diagram) };
}

/**
 * Opens the file from the disk in a page of its own, and lists what it asks for besides itself and
 * what its policy refuses.
 */
async function openFromDisk(page: Page, testInfo: TestInfo, html: Buffer) {
  const filePath = testInfo.outputPath("diagram.dbts.html");
  writeFileSync(filePath, html);
  const fileAddress = pathToFileURL(filePath).href;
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
  await filePage.goto(fileAddress);
  const refused = () =>
    filePage.evaluate(() => (globalThis as unknown as { refused: string[] }).refused);
  return { filePage, requests, refused };
}

test("EX-14.1 the editor writes one small HTML file with the diagram, and asks the network for nothing", async ({
  page,
}) => {
  await openSample(page, "real");
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  const dialog = await openExportWithFormat(page, "HTML file");
  await expect(
    dialog.getByText(
      "Whoever has the file can open the diagram, with its comments, notes and sample data.",
    ),
  ).toBeVisible();
  await expect(dialog.locator("[data-export-html-address]")).toHaveText(appAddress);

  const requests: string[] = [];
  page.context().on("request", (request) => {
    if (!isInMemoryUrl(request.url())) {
      requests.push(request.url());
    }
  });
  const downloading = page.waitForEvent("download");
  const html = (await downloadBytes(page, dialog)).toString("utf8");
  expect((await downloading).suggestedFilename()).toBe("online-shop.dbts.html");
  expect(requests).toEqual([]);

  const data = /<template [^>]+>([\w-]+)<\/template>/.exec(html)![1]!;
  expect(Buffer.byteLength(html) - data.length).toBeLessThanOrEqual(20 * 1024);
  const held = inflateRawSync(Buffer.from(data, "base64url")).toString("utf8");
  expect(held).toBe((await exportAs(page, "JSON")).toString("utf8"));
});

test("EX-14.1 the page's link takes the diagram behind the # of the address the dialog named", async ({
  page,
}, testInfo) => {
  await openDiagramFile(page, generateDiagram(3, { name: "Three tables" }));
  const html = await exportAs(page, "HTML file");
  const json = await exportAs(page, "JSON");
  const { filePage, requests, refused } = await openFromDisk(page, testInfo, html);
  await expect(filePage).toHaveTitle("Three tables - DBTableSketch");
  await expect(filePage.getByRole("heading", { name: "Three tables" })).toBeVisible();
  await expect(filePage.getByText("A database diagram with 3 tables")).toBeVisible();
  await expect(filePage.getByText(appAddress, { exact: true })).toBeVisible();

  const link = filePage.getByRole("link", { name: "Open in DBTableSketch" });
  // The style's hash is allowed too.
  await expect(link).toHaveCSS("font-weight", "600");
  const [address, data] = (await link.getAttribute("href"))!.split("#snapshot=");
  expect(address).toBe(appAddress);
  expect(inflateRawSync(Buffer.from(data!, "base64url")).toString("utf8")).toBe(
    json.toString("utf8"),
  );
  expect(requests).toEqual([]);
  expect(await refused()).toEqual([]);
});

test("EX-14.6 nothing of the diagram runs in the file: its texts are letters and it loads nothing", async ({
  page,
}, testInfo) => {
  await openDiagramFile(page, attackingDiagram());
  const { filePage, requests, refused } = await openFromDisk(
    page,
    testInfo,
    await exportAs(page, "HTML file"),
  );
  await expect(filePage.getByRole("heading")).toHaveText(attack);
  await expect(filePage).toHaveTitle(`${attack} - DBTableSketch`);
  await expect(filePage.getByRole("link")).toHaveAttribute("href", /#snapshot=[\w-]+$/);
  const found = await filePage.evaluate(() => ({
    hasRun: "hasFileRun" in globalThis,
    images: document.images.length,
    scripts: document.scripts.length,
    elementsInData: document.querySelector("template")!.content.childElementCount,
  }));
  expect(found).toEqual({ hasRun: false, images: 0, scripts: 1, elementsInData: 0 });
  expect(requests).toEqual([]);
  expect(await refused()).toEqual([]);
});

test("EX-14.6 the file's policy refuses every other script, style, image and request", async ({
  page,
}, testInfo) => {
  await openDiagramFile(page, generateDiagram(1));
  const html = (await exportAs(page, "HTML file")).toString("utf8");
  // What the attack would be if a text of the diagram got onto the page as it is.
  const attacked = html.replace(
    "<main>",
    `<main><script>globalThis.hasFileRun = true;</script><style>main { display: none; }</style>` +
      `<img alt="" src="https://outside.example/x.png" onerror="globalThis.hasFileRun = true">`,
  );
  expect(attacked).not.toBe(html);
  const { filePage, refused } = await openFromDisk(page, testInfo, Buffer.from(attacked));
  await expect(filePage.getByRole("heading")).toBeVisible();
  await expect
    .poll(async () => (await refused()).map((refusal) => refusal.split("-src")[0]).sort())
    .toEqual(expect.arrayContaining(["img", "script", "style"]));
  expect(await filePage.evaluate(() => "hasFileRun" in globalThis)).toBe(false);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing on the file's page (${colorScheme})`, async ({ page }, testInfo) => {
    await openDiagramFile(page, generateDiagram(1));
    const html = (await exportAs(page, "HTML file")).toString("utf8");
    // axe runs in the page, which the file's own policy would not let it.
    const { filePage } = await openFromDisk(
      page,
      testInfo,
      Buffer.from(html.replace(/<meta http-equiv[^>]+>/, "")),
    );
    await filePage.emulateMedia({ colorScheme });
    expect((await new AxeBuilder({ page: filePage }).analyze()).violations).toEqual([]);
  });
}
