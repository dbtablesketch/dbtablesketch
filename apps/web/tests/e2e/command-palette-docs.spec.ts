// The user docs in the command palette (NV-12), on the design preview and the static build: the Help
// group below all others, a page opened at its heading in a new tab, and one request for the docs'
// file. The server build's are in tests/server/command-palette-docs.spec.ts, the search's own tests
// in src/lib/features/docs-search/find-docs.test.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { card, clickHeader, openSample, sides } from "./canvas-behavior-pages";
import {
  answerForTheSite,
  closePalette,
  docsFileRequests,
  docsOptions,
  expectDocsTab,
  expectNewTryAtTheNextOpening,
  expectOneRequestForTheDocs,
  groupHeadings,
  helpGroup,
  isDocsFile,
  recordRequests,
  waitForQuietApp,
} from "./command-palette-docs-pages";
import { searchInPalette } from "./switch-diagram-pages";

/** The site that the app is on (WS-04.3). */
const siteAddress = `${appOrigin}/dbtablesketch/`;

for (const side of sides) {
  test.describe(`docs in the command palette (${side})`, () => {
    test(`NV-12.2 a Help group below all others lists up to five places of the docs with the text found (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await searchInPalette(page, "orders");
      await expect(helpGroup(page)).toBeVisible();
      await expect(groupHeadings(page)).toHaveText(["Tables", "Columns", "Help"]);
      await expect(page.getByRole("option").last()).toHaveAttribute("data-palette-group", "help");

      await searchInPaletteAgain("foreign key");
      await expect(docsOptions(page)).toHaveCount(5);
      const firstPlace = docsOptions(page).first();
      await expect(firstPlace).toContainText("Relationships");
      await expect(firstPlace).toContainText("Link columns with foreign keys");
      await expect(firstPlace).toHaveAccessibleName(
        /^Relationships, Link columns with foreign keys/,
      );
      const places = await docsOptions(page).allTextContents();
      await searchInPaletteAgain("FOREIGN Key");
      await expect(docsOptions(page)).toHaveText(places);

      await searchInPaletteAgain("fo");
      await expect(helpGroup(page)).toHaveCount(0);

      async function searchInPaletteAgain(search: string) {
        await page
          .getByRole("dialog", { name: "Command palette" })
          .getByRole("combobox")
          .fill(search);
      }
    });

    test(`NV-12.3 Enter and a click open the page at its heading in a new tab, and the diagram stays as it was (${side})`, async ({
      page,
    }) => {
      await answerForTheSite(page.context(), siteAddress);
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("ArrowRight");
      const undoButton = page
        .getByRole("toolbar", { name: "Canvas controls" })
        .getByRole("button", { name: "Undo" });
      await expect(undoButton).toBeEnabled();
      const editorAddress = page.url();

      await searchInPalette(page, "how do I undo?");
      const undoPlace = docsOptions(page).first();
      await expect(undoPlace).toHaveAccessibleName(/^Selecting and editing, Undo and redo, /);
      await expect(undoPlace).toHaveAttribute("aria-selected", "true");
      const undoAddress = `${siteAddress}docs/editor/selecting-and-editing/#undo-and-redo`;
      await expectDocsTab(page, () => page.keyboard.press("Enter"), undoAddress);

      await searchInPalette(page, "how do I undo?");
      await expectDocsTab(page, () => undoPlace.click(), undoAddress);

      expect(page.url()).toBe(editorAddress);
      await expect(card(page, "users")).toHaveClass(/ring-2/);
      await undoButton.click();
      await expect(undoButton).toBeDisabled();
    });

    test(`NV-12.4 the docs' file is the one request of a search, which works offline after it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await waitForQuietApp(page);
      const requests = await expectOneRequestForTheDocs(page);
      expect(requests.map((request) => new URL(request.url()).pathname)).toEqual([
        expect.stringMatching(new RegExp(`^${basePath}/_app/immutable/assets/user-docs`)),
      ]);
    });

    test(`NV-12.4 a file that fails once leaves only the Help group out, and the next opening loads it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await expectNewTryAtTheNextOpening(page, "orders");
    });

    test(`NV-12.2 every result is reached with the keyboard, and axe finds nothing with a Help group (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await searchInPalette(page, "table");
        await expect(helpGroup(page)).toBeAttached();
        // The palette fades in, and axe would read its half-way colors.
        await page.waitForTimeout(300);
        const options = page.getByRole("option");
        for (let step = 1; step < (await options.count()); step++) {
          await page.keyboard.press("ArrowDown");
        }
        await expect(options.last()).toHaveAttribute("aria-selected", "true");
        await expect(options.last()).toHaveAttribute("data-palette-group", "help");
        await expect(options.last()).toBeInViewport({ ratio: 0.9 });
        const axeResults = await new AxeBuilder({ page }).analyze();
        expect(
          axeResults.violations,
          `${colorScheme}: ${JSON.stringify(axeResults.violations, null, 2)}`,
        ).toEqual([]);
        await closePalette(page);
      }
    });
  });
}

test("NV-12.2 the Help group is below the diagrams too", async ({ page }) => {
  await openSample(page, "preview");
  await searchInPalette(page, "blog");
  await expect(helpGroup(page)).toBeVisible();
  const headings = await groupHeadings(page).allTextContents();
  expect(headings.map((heading) => heading.trim()).slice(-2)).toEqual(["Diagrams", "Help"]);
});

test("NV-12.4 an answer that comes after the palette has closed is kept", async ({ page }) => {
  await openSample(page, "real");
  const requests = recordRequests(page.context());
  let sendFile = () => {};
  const isFileSent = new Promise<void>((resolve) => (sendFile = resolve));
  await page.context().route(
    (url) => isDocsFile(url.href),
    async (route) => {
      await isFileSent;
      await route.continue();
    },
  );
  await searchInPalette(page, "");
  await page.keyboard.type("print");
  await expect.poll(() => docsFileRequests(requests).length).toBe(1);
  await expect(helpGroup(page)).toHaveCount(0);
  await closePalette(page);
  const answer = page.waitForResponse((response) => isDocsFile(response.url()));
  sendFile();
  await (await answer).finished();

  await searchInPalette(page, "print");
  await expect(docsOptions(page).first()).toContainText("Documentation of a diagram");
  expect(docsFileRequests(requests)).toHaveLength(1);
});

test("NV-12.5 HTML and a script in the docs show as text", async ({ page }) => {
  const image = '<img src="x" onerror="window.hasRunDocsCode = true">';
  const script = "<script>window.hasRunDocsCode = true</script>";
  await page.context().route(
    (url) => isDocsFile(url.href),
    (route) =>
      route.fulfill({
        json: {
          pages: [
            {
              address: "docs/zebra/",
              title: `Zebra ${image}`,
              description: `A zebra ${script}`,
              sections: [{ heading: `Zebra stripes ${image}`, slug: "stripes", text: script }],
            },
          ],
        },
      }),
  );
  await openSample(page, "real");
  await searchInPalette(page, "zebra");
  await expect(docsOptions(page)).toHaveCount(2);
  await expect(docsOptions(page).first()).toContainText(image);
  await expect(docsOptions(page).first()).toContainText(script);
  await expect(docsOptions(page).last()).toContainText("Zebra stripes <img");
  await expect(docsOptions(page).locator("img, script")).toHaveCount(0);
  expect(await page.evaluate(() => "hasRunDocsCode" in window)).toBe(false);
});
