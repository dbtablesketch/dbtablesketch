// The start page's templates (TP-01) and tools (IM-12.5) on the static build. The server's
// playground has its own spec (tests/server/playground-templates.spec.ts).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { minutesAgo, readSavedDocumentText, saveDiagramsInBrowser } from "./browser-storage";
import { tableNode, waitForCanvas } from "./canvas-diagrams";
import { holdIdleCallbacks, runHeldIdleCallbacks } from "./core-wasm-pages";
import { renameDiagram } from "./diagram-files";
import { firstVisitAnswered, reopenLastDiagramStorageState } from "./first-visit-answered";
import { issuesPanel, openIssuesPanel, statusIssueCount } from "./issues-pages";
import { saveStatus } from "./saving-editor-pages";
import {
  chooseTemplate,
  expectCardsInTheColumn,
  startPageTools,
  templateCard,
  templateCards,
} from "./start-page-pages";

const templates = [
  { name: "Online shop", database: "PostgreSQL", tableCount: 18 },
  { name: "Blog", database: "PostgreSQL", tableCount: 9 },
  { name: "Team project tracker", database: "PostgreSQL", tableCount: 10 },
  { name: "Booking", database: "PostgreSQL", tableCount: 9 },
  { name: "School", database: "MySQL", tableCount: 10 },
] as const;

const emptyListText = "No diagrams in this browser yet";
/** Every id in the Blog template's document starts with this, and no other file of the app has it. */
const blogDocumentIdStart = "019b5f01-0000-7000-8000-";

const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

async function openStartPage(page: Page) {
  await page.goto(`${basePath}/`);
  await expect(page.getByText(emptyListText)).toBeVisible();
}

async function goBackToTheList(page: Page) {
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page).toHaveURL(`${basePath}/`);
}

function openDiagramId(page: Page): string {
  return decodeURIComponent(new URL(page.url()).pathname.split("/").at(-1) ?? "");
}

test.describe("templates on the start page", () => {
  test("TP-01.1 each card shows its drawing, name, line, database and number of tables", async ({
    page,
  }) => {
    await openStartPage(page);

    await expect(page.getByRole("heading", { level: 2, name: "Templates" })).toBeVisible();
    await expect(templateCards(page)).toHaveCount(templates.length);
    for (const [index, { name, database, tableCount }] of templates.entries()) {
      const card = templateCards(page).nth(index);
      await expect(card).toHaveAccessibleName(name);
      await expect(card).toHaveAccessibleDescription(
        new RegExp(`^[A-Z].+\\. ${database} · ${tableCount} tables$`),
      );
      const drawnTables = page.locator("[data-template]").nth(index).locator("[data-drawn-table]");
      await expect(drawnTables).toHaveCount(tableCount);
      await expect(drawnTables.first()).toBeVisible();
    }
  });

  test("TP-01.1 Tab goes from card to card in order, and Enter opens the one with focus", async ({
    page,
  }) => {
    await openStartPage(page);
    await templateCard(page, "Online shop").focus();
    for (const { name } of templates.slice(1)) {
      await page.keyboard.press("Tab");
      await expect(templateCard(page, name)).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("editor-title")).toHaveText("School");
  });

  for (const [screen, width] of [
    ["a laptop", 1440],
    ["a phone", 390],
  ] as const) {
    test(`TP-01.1 IM-12.5 axe finds no violations in either theme on ${screen}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await openStartPage(page);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations, `${colorScheme}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
      }
    });
  }

  test("TP-01.1 the cards are in one column on a phone, and nothing is wider than the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStartPage(page);
    const leftEdges = await templateCards(page).evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().left),
    );
    expect(new Set(leftEdges).size).toBe(1);
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(390);
  });

  test("TP-01.1 on a phone saved diagrams with long names stay in the page's column", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStartPage(page);
    await saveDiagramsInBrowser(page, [
      {
        id: "orders",
        name: "Orders, invoices, refunds and deliveries of every shop",
        dialect: "postgresql",
        tableCount: 12,
        savedAt: minutesAgo(5),
      },
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(90) },
    ]);
    await page.reload();
    await expect(savedDiagramList(page).getByRole("article")).toHaveCount(2);
    await expectCardsInTheColumn(page);
  });

  for (const { name, tableCount } of templates) {
    test(`TP-01.2 ${name} opens in the editor, whole and with every note's text in full`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openStartPage(page);
      await chooseTemplate(page, name);
      await waitForCanvas(page);

      await expect(page.locator("[data-table-node]")).toHaveCount(tableCount);
      const canvas = (await page.locator(".svelte-flow").boundingBox())!;
      const isInView = await page.locator("[data-table-node], [data-note-node]").evaluateAll(
        (nodes, view) =>
          nodes.every((node) => {
            const box = node.getBoundingClientRect();
            return (
              box.left >= view.x &&
              box.top >= view.y &&
              box.right <= view.x + view.width &&
              box.bottom <= view.y + view.height
            );
          }),
        canvas,
      );
      expect(isInView).toBe(true);

      await page.evaluate(() => document.fonts.ready);
      const cutNotes = await page
        .locator("[data-note-node] p")
        .evaluateAll((texts) =>
          texts
            .filter((text) => text.scrollHeight > text.clientHeight + 1)
            .map((text) => `${text.textContent}: ${text.scrollHeight} in ${text.clientHeight}`),
        );
      expect(cutNotes).toEqual([]);
    });
  }

  test("TP-01.2 a template is a saved diagram of one's own, and choosing it again makes another", async ({
    page,
  }) => {
    await openStartPage(page);
    await chooseTemplate(page, "Blog");
    await waitForCanvas(page);
    const firstId = openDiagramId(page);
    expect(await readSavedDocumentText(page, firstId)).toContain('"name": "Blog"');

    await renameDiagram(page, "Company blog");
    await expect(saveStatus(page)).toContainText("saved");
    await expect
      .poll(async () => (await readSavedDocumentText(page, firstId)) ?? "")
      .toContain('"name": "Company blog"');
    const changedText = await readSavedDocumentText(page, firstId);

    await goBackToTheList(page);
    await chooseTemplate(page, "Blog");
    await waitForCanvas(page);
    expect(openDiagramId(page)).not.toBe(firstId);
    expect(await readSavedDocumentText(page, firstId)).toBe(changedText);

    await goBackToTheList(page);
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog", "Company blog"]);
  });

  test("TP-01.2 while a diagram is made its card says so, and another click makes nothing", async ({
    page,
  }) => {
    await holdIdleCallbacks(page);
    await openStartPage(page);
    let letScriptsLoad = () => {};
    const scriptsMayLoad = new Promise<void>((resolve) => (letScriptsLoad = resolve));
    await page.route("**/*.js", async (route) => {
      await scriptsMayLoad;
      await route.continue();
    });

    await templateCard(page, "Blog").click();
    await expect(templateCard(page, "Blog")).toHaveAttribute("aria-busy", "true");
    await expect(page.locator('[data-template="blog"]')).toContainText("Creating...");
    await expect(page.getByRole("status")).toHaveText("Creating Blog...");
    await templateCard(page, "Blog").click();
    await templateCard(page, "School").click();
    letScriptsLoad();

    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await goBackToTheList(page);
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog"]);
  });

  test("TP-01.2 where the browser stores nothing, the page says that no diagram was made", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });
    });
    await page.goto(`${basePath}/`);
    await templateCard(page, "Blog").click();
    await expect(page.getByText("The diagram was not created")).toBeVisible();
    await expect(page).toHaveURL(`${basePath}/`);
    await expect(templateCard(page, "Blog")).toHaveAttribute("aria-busy", "false");
  });

  test("TP-01.4 the three warnings of Online shop each go with one click", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openStartPage(page);
    await chooseTemplate(page, "Online shop");
    await waitForCanvas(page);
    await expect(statusIssueCount(page)).toHaveText("3 warnings");
    await openIssuesPanel(page);

    for (const [message, fixLabel] of [
      ["reviews.customer_id is a foreign key without an index", "Add an index"],
      ["shipment_events has no primary key", "Add an id primary key"],
      ["deliveries.supplier_id looks like a foreign key", /^Link to .*suppliers\.id$/],
    ] as const) {
      const issue = issuesPanel(page).locator("li", { hasText: message });
      await issue.getByRole("button", { name: fixLabel }).click();
      await expect(issue).toHaveCount(0);
    }
    await expect(issuesPanel(page)).toContainText("No issues. Nice and tidy.");
  });

  test("TP-01.6 a template's document is loaded when it is chosen", async ({ page }) => {
    await holdIdleCallbacks(page);
    const scriptTexts: Promise<string>[] = [];
    page.on("response", (response) => {
      if (new URL(response.url()).pathname.endsWith(".js")) {
        scriptTexts.push(response.text().catch(() => ""));
      }
    });
    const isBlogLoaded = async () =>
      (await Promise.all(scriptTexts)).some((text) => text.includes(blogDocumentIdStart));

    await openStartPage(page);
    await page.waitForLoadState("networkidle");
    expect(scriptTexts.length).toBeGreaterThan(0);
    expect(await isBlogLoaded()).toBe(false);

    await chooseTemplate(page, "Blog");
    expect(await isBlogLoaded()).toBe(true);
  });

  test("TP-01.6 once the page was idle, a template opens with the network gone", async ({
    page,
    context,
  }) => {
    await holdIdleCallbacks(page);
    await openStartPage(page);
    await runHeldIdleCallbacks(page);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");

    await context.setOffline(true);
    await chooseTemplate(page, "School");
    await waitForCanvas(page);
    await expect(tableNode(page, "students")).toBeVisible();
  });
});

test.describe("where a template's diagram is saved", () => {
  test.use({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: appOrigin,
          localStorage: [
            {
              name: firstVisitAnswered.name,
              value: JSON.stringify({
                ...JSON.parse(firstVisitAnswered.value),
                newDiagramPlace: "device",
              }),
            },
          ],
        },
      ],
    },
  });

  test("TP-01.2 with This device chosen for new diagrams, it opens without asking for a folder", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "showDirectoryPicker", {
        configurable: true,
        value: () => {
          document.documentElement.dataset.askedForFolder = "true";
          return Promise.reject(new DOMException("No folder chosen", "AbortError"));
        },
      });
    });
    await openStartPage(page);
    await chooseTemplate(page, "Blog");
    await expect(page.locator("html")).not.toHaveAttribute("data-asked-for-folder");
    expect(await readSavedDocumentText(page, openDiagramId(page))).toContain('"name": "Blog"');
  });
});

test.describe("templates on a first visit", () => {
  // A browser that never answered.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("TP-01.3 no template opens by itself", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const question = page.getByRole("dialog", { name: "Where should new diagrams be saved?" });
    await question.getByText("Browser", { exact: true }).click();
    await question.getByRole("button", { name: "Save choice" }).click();
    await expect(page.getByText(emptyListText)).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await expect(page.getByText(emptyListText)).toBeVisible();
    await expect(page).toHaveURL(`${basePath}/`);
  });
});

test.describe("templates and the diagram open last", () => {
  test.use({ storageState: reopenLastDiagramStorageState(appOrigin) });

  test("TP-01.3 an unchanged template's diagram is not reopened, and a changed one is", async ({
    page,
  }) => {
    await openStartPage(page);
    await chooseTemplate(page, "Blog");
    await waitForCanvas(page);
    const diagramAddress = page.url();
    // Opened again at its own address, it still counts as unchanged.
    await page.reload();
    await waitForCanvas(page);

    await page.goto(`${basePath}/`);
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Blog"]);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await expect(page).toHaveURL(`${basePath}/`);

    await savedDiagramList(page).getByRole("link", { name: "Blog" }).click();
    await waitForCanvas(page);
    await renameDiagram(page, "Company blog");
    await expect
      .poll(async () => (await readSavedDocumentText(page, openDiagramId(page))) ?? "")
      .toContain('"name": "Company blog"');

    await page.goto(`${basePath}/`);
    await expect(page).toHaveURL(diagramAddress);
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  });

  test("TP-01.3 the diagram open before an unchanged template's is still the last one", async ({
    page,
  }) => {
    await openStartPage(page);
    await saveDiagramsInBrowser(page, [
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(10) },
    ]);
    await page.reload();
    await savedDiagramList(page).getByRole("link", { name: "Shop" }).click();
    await waitForCanvas(page);
    await goBackToTheList(page);
    await chooseTemplate(page, "Blog");
    await waitForCanvas(page);

    await page.goto(`${basePath}/`);

    await expect(page).toHaveURL(`${basePath}/d/shop`);
  });
});

test.describe("tools on the start page", () => {
  test("IM-12.5 the section Tools has the pages of /tools in their order, with the same words", async ({
    page,
  }) => {
    await openStartPage(page);
    await expect(page.getByRole("heading", { level: 2, name: "Tools" })).toBeVisible();
    const cards = startPageTools(page).getByRole("listitem");
    await expect(cards).toHaveCount(4);
    const cardTexts = await cards.allInnerTexts();

    await page.goto(`${basePath}/tools`);
    const toolsPageCards = page.getByRole("list", { name: "Tools" }).getByRole("listitem");
    await expect(toolsPageCards).toHaveCount(4);
    expect(cardTexts).toEqual(await toolsPageCards.allInnerTexts());
  });

  for (const [title, pageName] of [
    ["SQL to diagram", "sql-to-diagram"],
    ["DBML to diagram", "dbml-to-diagram"],
    ["SQL formatter", "sql-formatter"],
    ["AI prompts", "ai-prompts"],
  ] as const) {
    test(`IM-12.5 the card ${title} opens its page`, async ({ page }) => {
      await openStartPage(page);
      await startPageTools(page).getByRole("link", { name: title }).click();
      await expect(page).toHaveURL(`${basePath}/tools/${pageName}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    });
  }

  test("IM-12.5 the start page links to no design preview, whose addresses still open", async ({
    page,
  }) => {
    await openStartPage(page);
    const addresses = await page
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(addresses.filter((address) => /design-preview|\/d\//.test(address))).toEqual([]);
    await expect(page.getByText(/design preview/i)).toHaveCount(0);

    for (const [sampleId, title] of [
      ["online-shop", "Online shop"],
      ["blog", "Blog"],
    ] as const) {
      await page.goto(`${basePath}/d/${sampleId}`);
      await expect(page.getByTestId("editor-title")).toHaveText(title);
      await expect(page.getByText("design preview", { exact: true })).toBeVisible();
    }
    await page.goto(`${basePath}/design-preview/tools`);
    await expect(page.getByRole("heading", { level: 1, name: "Tools" })).toBeVisible();
  });
});

// Pictures to look at, which CI keeps for a day (ci.yml, e2e); they are compared with nothing.
for (const [screen, viewport] of [
  ["laptop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`the start page on a ${screen} shows the templates and the tools`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openStartPage(page);
    if (screen === "laptop") {
      // With no saved diagram both sections begin on the first screen.
      await expect(page.getByRole("heading", { level: 2, name: "Templates" })).toBeInViewport();
      await expect(page.getByRole("heading", { level: 2, name: "Tools" })).toBeInViewport();
    }
    const takePictures = async (state: string) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.screenshot({
          path: `test-results/pictures/start-page-${screen}-${state}-${colorScheme}.png`,
          fullPage: true,
        });
      }
    };
    await takePictures("empty");
    await saveDiagramsInBrowser(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 6, savedAt: minutesAgo(90) },
    ]);
    await page.reload();
    await expect(savedDiagramList(page).getByRole("article")).toHaveCount(2);
    await takePictures("with-diagrams");
  });
}
