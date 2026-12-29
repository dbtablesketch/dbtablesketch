// The page with prompts for an AI chat on the static build (AL-01), and the two ways its answer
// comes back: a link, and a code block pasted into Import.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { downloadWithSaveAs, withoutFileSystemAccess } from "./diagram-files";
import { readBrowserStorageText, watchRequestTexts } from "./diagram-links-pages";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import { expectNoAxeViolations } from "./manage-access-pages";
import {
  choosePrompt,
  comparableDiagram,
  copyPromptButton,
  exampleAnswer,
  importCodeBlock,
  openDiagramForLongAnswer,
  promptCopyStatus,
  promptKind,
  promptText,
} from "./tools-ai-prompts-pages";
import { toolDialect } from "./tools-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Only the prompts have it, so it tells whether a script holds them. */
const promptMarker = "WHAT I NEED";

const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);
const kinds = ["SQL", "JSON"] as const;

async function openPromptsPage(page: Page, toolsPath = "tools") {
  await page.goto(`${basePath}/${toolsPath}/ai-prompts`);
  await expect(page.getByRole("heading", { level: 1, name: "AI prompts" })).toBeVisible();
}

const whenPrefetched = (page: Page) =>
  expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true", {
    timeout: 20_000,
  });

for (const toolsPath of ["tools", "design-preview/tools"]) {
  test(`AL-01.1 AL-01.2 /${toolsPath}/ai-prompts has both prompts for every database, for this app's address`, async ({
    page,
  }) => {
    await openPromptsPage(page, toolsPath);
    await expect(page).toHaveTitle("AI prompts | DBTableSketch");
    const appAddress = `${new URL(page.url()).origin}${basePath}/`;
    for (const [dialectName, driver] of [
      ["MySQL", "mysql"],
      ["MariaDB", "mariadb"],
      ["PostgreSQL", "pgsql"],
      ["SQL Server", "sqlsrv"],
      ["SQLite", "sqlite"],
    ] as const) {
      for (const [kind, linkKey] of [
        ["SQL", "ddl"],
        ["JSON", "patch"],
      ] as const) {
        await choosePrompt(page, kind, dialectName);
        const { link } = await exampleAnswer(page, kind);
        expect(link.startsWith(`${appAddress}?driver=${driver}#${linkKey}=`), link).toBe(true);
      }
    }
    await expect(promptText(page)).not.toBeEditable();
  });
}

test("AL-01.1 /tools lists the page, and Copy puts exactly the shown prompt on the clipboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${basePath}/tools`);
  await page.getByRole("link", { name: "AI prompts" }).click();
  await expect(page).toHaveURL(`${basePath}/tools/ai-prompts`);
  for (const kind of kinds) {
    await choosePrompt(page, kind, "PostgreSQL");
    await copyPromptButton(page).click();
    await expect(copyPromptButton(page)).toHaveText("Copied");
    await expect(promptCopyStatus(page)).toHaveText(/^The prompt is copied\./);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await promptText(page).inputValue(),
    );
  }
  await expect(copyPromptButton(page)).toHaveText("Copy");
});

test("AL-01.1 without a clipboard the prompt is selected to copy by hand", async ({ page }) => {
  // As on a server reached without HTTPS.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }),
  );
  await openPromptsPage(page);
  await copyPromptButton(page).click();
  await expect(promptCopyStatus(page)).toContainText("copy it with your keyboard");
  await expect(promptText(page)).toBeFocused();
  const { selectedLength, length } = await promptText(page).evaluate((element) => {
    const { selectionStart, selectionEnd, value } = element as HTMLTextAreaElement;
    return { selectedLength: selectionEnd - selectionStart, length: value.length };
  });
  expect(selectedLength).toBe(length);
});

test("AL-01.1 choosing and copying send nothing and store nothing", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPromptsPage(page);
  await whenPrefetched(page);
  const storedBefore = await readBrowserStorageText(page);
  const requestTexts = watchRequestTexts(page);
  await choosePrompt(page, "JSON", "SQL Server");
  await copyPromptButton(page).click();
  await expect(copyPromptButton(page)).toHaveText("Copied");
  await expect(copyPromptButton(page)).toHaveText("Copy");
  expect(requestTexts).toEqual([]);
  expect(await readBrowserStorageText(page)).toBe(storedBefore);
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe("");
});

for (const kind of kinds) {
  test(`AL-01.4 the ${kind} of a code block pasted into Import gives the same diagram as the link`, async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openPromptsPage(page);
    await choosePrompt(page, kind, "PostgreSQL");
    await expect(
      page.getByRole("heading", { name: "When the chat gives a code block instead of a link" }),
    ).toBeVisible();
    const { text, link } = await exampleAnswer(page, kind);

    await openDiagramForLongAnswer(page, "PostgreSQL");
    await importCodeBlock(page, text);
    await expectTablesInStatusBar(page, 2);
    const imported = comparableDiagram(await downloadWithSaveAs(page));

    await page.goto(link);
    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 2);
    const opened = comparableDiagram(await downloadWithSaveAs(page));
    expect(opened.schema.tables.map(({ name }) => name).sort()).toEqual(["customers", "orders"]);
    expect(imported).toEqual(opened);
  });

  test(`AL-01.5 a link with ${kind} saves nothing before a person does`, async ({ page }) => {
    await openPromptsPage(page);
    await choosePrompt(page, kind, "MySQL");
    const { link } = await exampleAnswer(page, kind);
    await page.goto(link);
    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 2);
    expect(await readBrowserStorageText(page)).not.toContain("customers");

    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  });
}

test("AL-01.5 a link of another kind, or with two parts, opens nothing", async ({ page }) => {
  await openPromptsPage(page);
  await choosePrompt(page, "SQL", "SQLite");
  const { link } = await exampleAnswer(page, "SQL");
  for (const wrongLink of [link.replace("#ddl=", "#sql="), `${link}&patch=%7B%7D`]) {
    // From another page, since a changed hash alone loads nothing anew.
    await page.goto(`${basePath}/tools`);
    await page.goto(wrongLink);
    await expect(page.locator("[data-link-problem]")).toHaveText("This link could not be opened.");
    await page.keyboard.press("Escape");
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  }
});

test("AL-01.6 the page works by keyboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPromptsPage(page);
  await promptKind(page, "SQL").focus();
  await page.keyboard.press("ArrowDown");
  await expect(promptKind(page, "JSON")).toBeChecked();
  await expect(promptText(page)).toHaveValue(/\nThis JSON:\n/);
  await page.keyboard.press("Tab");
  await expect(toolDialect(page)).toBeFocused();
  await page.keyboard.type("Post");
  await expect(toolDialect(page)).toHaveValue("postgresql");
  await page.keyboard.press("Tab");
  await expect(copyPromptButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(promptCopyStatus(page)).toHaveText(/^The prompt is copied\./);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^Design a PostgreSQL database /,
  );
  await page.keyboard.press("Tab");
  await expect(promptText(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Open a new PostgreSQL diagram" })).toBeFocused();
});

for (const width of [1280, 360]) {
  test(`AL-01.6 axe finds nothing on the page in both themes, ${width} px wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openPromptsPage(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoAxeViolations(page, `the AI prompts (${colorScheme})`);
    }
    const { contentWidth, screenWidth } = await page.evaluate(() => ({
      contentWidth: document.documentElement.scrollWidth,
      screenWidth: document.documentElement.clientWidth,
    }));
    expect(contentWidth).toBeLessThanOrEqual(screenWidth);
  });
}

test("AL-01.6 no script the editor loads has the prompts", async ({ page }) => {
  const scriptAddresses = new Set<string>();
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith(".js")) {
      scriptAddresses.add(request.url());
    }
  });
  const scriptsWithPrompts = async () => {
    const found: string[] = [];
    for (const address of scriptAddresses) {
      const answer = await page.request.get(address);
      if ((await answer.text()).includes(promptMarker)) {
        found.push(address);
      }
    }
    return found;
  };
  await page.goto(`${basePath}/?driver=pgsql`);
  await expect(page).toHaveURL(editorAddress);
  await whenPrefetched(page);
  expect(scriptAddresses.size).toBeGreaterThan(0);
  expect(await scriptsWithPrompts()).toEqual([]);

  await openPromptsPage(page);
  expect(await scriptsWithPrompts()).toHaveLength(1);
});

// Pictures to look at, which CI keeps for a day (ci.yml, e2e); they are compared with nothing.
for (const [screen, viewport] of [
  ["laptop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`the AI prompts on a ${screen}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openPromptsPage(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({
        path: `test-results/pictures/ai-prompts-${screen}-${colorScheme}.png`,
        fullPage: true,
      });
    }
  });
}
