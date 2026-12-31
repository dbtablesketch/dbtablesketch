// The user docs in the command palette (NV-12) on the server build: the docs' file comes from the
// server itself, and a page opens on the published site, which a server's version belongs to. The
// static build's are in tests/e2e/command-palette-docs.spec.ts.
import {
  answerForTheSite,
  docsFileRequests,
  docsOptions,
  expectDocsTab,
  expectNewTryAtTheNextOpening,
  expectOneRequestForTheDocs,
  groupHeadings,
  helpGroup,
  waitForQuietApp,
} from "../e2e/command-palette-docs-pages";
import { searchInPalette } from "../e2e/switch-diagram-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** The site of every version up to 1.0.0 (WS-04.3, EX-14.3). */
const siteAddress = "https://shibbir.me/dbtablesketch/";

test("NV-12.2 NV-12.3 on a server the Help group is the last one, and Enter opens the published docs", async ({
  page,
}) => {
  await answerForTheSite(page.context(), siteAddress);
  await openOnlineShopFromServer(page);
  await searchInPalette(page, "orders");
  await expect(helpGroup(page)).toBeVisible();
  await expect(groupHeadings(page)).toHaveText(["Tables", "Columns", "Help"]);

  const search = page.getByRole("dialog", { name: "Command palette" }).getByRole("combobox");
  await search.fill("how do I undo?");
  await expect(docsOptions(page).first()).toHaveAccessibleName(
    /^Selecting and editing, Undo and redo, /,
  );
  await expectDocsTab(
    page,
    () => page.keyboard.press("Enter"),
    `${siteAddress}docs/editor/selecting-and-editing/#undo-and-redo`,
  );
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
});

test("NV-12.4 on a server the docs' file comes from it, once, and the search works offline after that", async ({
  page,
  server,
}) => {
  await openOnlineShopFromServer(page);
  await waitForQuietApp(page);
  const requests = await expectOneRequestForTheDocs(page);
  expect(docsFileRequests(requests)[0]?.url()).toContain(`${server.origin}/_app/immutable/assets/`);
});

test("NV-12.4 on a server a file that fails once is loaded at the next opening", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await expectNewTryAtTheNextOpening(page, "orders");
});
