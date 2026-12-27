// Steps of the diagram PDF's tests (EX-15.5), shared by the static build and the server build.
import { expect, type Page } from "@playwright/test";

import { expectOnlyOwnHost, readPdfBytes, recordRequests } from "./docs-pdf-pages";
import { downloadBytes, openExportWithFormat } from "./export-images-pages";

const isWriter = (address: string) => /diagram-pdf-worker/.test(address);
const isFont = (address: string) => /ibm-plex|noto-sans-math/.test(address);

/**
 * The first PDF loads its writer and its fonts, nothing before it does, and all of it comes from
 * where the app is. `openDiagram` opens the online shop in the editor.
 */
export async function checkFirstDiagramPdf(
  page: Page,
  openDiagram: () => Promise<void>,
): Promise<void> {
  const requests = recordRequests(page);
  await openDiagram();
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  const dialog = await openExportWithFormat(page, "PDF");
  const before = [...requests];
  expect(before.length).toBeGreaterThan(0);
  expect(before.filter((address) => isWriter(address) || isFont(address))).toEqual([]);

  const pdf = await readPdfBytes(await downloadBytes(page, dialog));
  expect(pdf.pages).toHaveLength(1);
  expect(pdf.pages[0]!.text).toContain("order_items");
  const after = requests.slice(before.length);
  expect(after.filter(isWriter).length).toBeGreaterThan(0);
  expect(after.filter(isFont).length).toBeGreaterThan(0);
  expectOnlyOwnHost(page, requests);
}
