// The usage analytics of the published app (WS-11), on the build with made-up IDs. Google is a
// stand-in that sets the cookies the real one sets, so nothing here reaches Google. Service workers
// are blocked: a request that one answers does not reach `context.route`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";

import { waitForCanvas } from "../e2e/canvas-diagrams";
import {
  createEmptyDiagram,
  downloadWithSaveAs,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { linkHash } from "../e2e/diagram-links-pages";
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { choosePastedText, importReading } from "../e2e/import-dialog-pages";
import { closePreferences, openPreferences, preferencesDialog } from "../e2e/preferences-pages";
import { appBasePath, appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";

const listAddress = `${appBasePath}/`;
const choiceEntryName = "dbtablesketch.usage-choice";
const containerAddress = "https://www.googletagmanager.com/gtm.js?id=GTM-FIXTURE";

const standInForGoogle = `
document.cookie = "_ga=GA1.1.1.1; path=/";
document.cookie = "_ga_FIXTURE=GS1.1.1; path=/";
`;

test.use({ serviceWorkers: "block" });

test.beforeEach(({ appServer }) => {
  appServer.switchTo(appVersions.withUsageAnalytics.buildFolder);
});

const questionOf = (page: Page) => page.getByRole("region", { name: "Counting visits" });
const answerButton = (page: Page, name: "Accept" | "No thanks") =>
  questionOf(page).getByRole("button", { name, exact: true });
const choiceSwitch = (page: Page) =>
  preferencesDialog(page).getByRole("switch", { name: "Count which pages and tools I use" });

/** Everything a request tells: its address, its headers and its body. */
type SentRequest = { address: string; text: string };

/** Answers for Google, and returns every request that leaves for another site than the app's own. */
async function watchOtherSites(context: BrowserContext): Promise<SentRequest[]> {
  const sentRequests: SentRequest[] = [];
  await context.route(
    (url) => url.hostname !== "localhost" && /^https?:$/.test(url.protocol),
    async (route) => {
      const request = route.request();
      const headers = JSON.stringify(await request.allHeaders());
      const address = request.url();
      sentRequests.push({ address, text: `${address}\n${headers}\n${request.postData() ?? ""}` });
      await route.fulfill({ contentType: "text/javascript", body: standInForGoogle });
    },
  );
  return sentRequests;
}

const addressesOf = (sentRequests: SentRequest[]) => sentRequests.map(({ address }) => address);

async function cookieNames(context: BrowserContext): Promise<string[]> {
  return (await context.cookies()).map((cookie) => cookie.name).sort();
}

/** Everything that was handed to the container since the page was loaded, as text. */
function handedOverText(page: Page): Promise<string> {
  return page.evaluate(() =>
    JSON.stringify((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []),
  );
}

type Handed = Record<string, unknown>;

/** What was counted since the page was loaded, pages and actions in short. */
async function countedNames(page: Page): Promise<string[]> {
  const entries = JSON.parse(await handedOverText(page)) as Handed[];
  return entries
    .filter(({ event }) => event === "page_counted" || event === "action_counted")
    .map(({ event, page_name: pageName, action_name: actionName, action_kind: actionKind }) =>
      event === "page_counted" ? String(pageName) : `${actionName}: ${actionKind}`,
    );
}

/** Waits until the app has loaded all it loads when idle, the usage analytics among them. */
async function waitForIdleApp(page: Page): Promise<void> {
  await expect(page.locator("html[data-app-code-prefetched]")).toBeAttached({ timeout: 20_000 });
  await page.waitForLoadState("networkidle");
}

/** A visitor who agreed on an earlier visit. */
async function agreeBeforeVisit(page: Page): Promise<void> {
  await page.addInitScript((name) => {
    if (localStorage.getItem(name) === null) {
      localStorage.setItem(name, "accepted");
    }
  }, choiceEntryName);
}

test("WS-11.1 a build without the IDs asks nothing and has no code of it", async ({
  appServer,
  context,
  page,
}) => {
  const { buildFolder } = appVersions.first;
  const scripts = readdirSync(buildFolder, { recursive: true, encoding: "utf8" }).filter((file) =>
    file.endsWith(".js"),
  );
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) {
    const scriptText = readFileSync(join(buildFolder, script), "utf8");
    expect(scriptText, script).not.toMatch(/googletagmanager/);
  }

  appServer.switchTo(buildFolder);
  const sentRequests = await watchOtherSites(context);
  await page.goto(listAddress);
  await waitForIdleApp(page);
  await expect(questionOf(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Preferences" }).click();
  await expect(preferencesDialog(page)).toBeVisible();
  await expect(choiceSwitch(page)).toHaveCount(0);
  expect(addressesOf(sentRequests)).toEqual([]);
});

test("WS-11.2 before an answer nothing is asked of Google, and No thanks is kept", async ({
  context,
  page,
}) => {
  const sentRequests = await watchOtherSites(context);
  await page.goto(listAddress);
  await expect(questionOf(page)).toBeVisible();
  await waitForIdleApp(page);
  expect(addressesOf(sentRequests)).toEqual([]);
  expect(await cookieNames(context)).toEqual([]);

  await answerButton(page, "No thanks").click();
  await expect(questionOf(page)).toHaveCount(0);
  await page.reload();
  await waitForIdleApp(page);
  await expect(questionOf(page)).toHaveCount(0);
  await createEmptyDiagram(page, { listAddress, diagramName: "Shop" });
  expect(addressesOf(sentRequests)).toEqual([]);
  expect(await cookieNames(context)).toEqual([]);
  expect(await handedOverText(page)).toBe("[]");
});

test("WS-11.2 the question waits for the one about where diagrams are saved", async ({
  context,
  page,
}) => {
  await watchOtherSites(context);
  // Nothing answered yet.
  await page.addInitScript(() => localStorage.clear());
  await page.goto(listAddress);
  const firstVisitDialog = page.getByRole("dialog", {
    name: "Where should new diagrams be saved?",
  });
  await expect(firstVisitDialog).toBeVisible();
  await waitForIdleApp(page);
  await expect(page.locator("[data-usage-question]")).toHaveCount(0);
  await firstVisitDialog.getByRole("button", { name: "Decide later" }).click();
  await expect(questionOf(page)).toBeVisible();
});

test("WS-11.2 in the editor the question covers no control, and the keyboard answers it", async ({
  context,
  page,
}) => {
  await watchOtherSites(context);
  await createEmptyDiagram(page, { listAddress, diagramName: "Shop" });
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 360, height: 740 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(questionOf(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("status-bar")).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const statusBarBox = (await page.getByTestId("status-bar").boundingBox())!;
        const questionBox = (await questionOf(page).boundingBox())!;
        return {
          gap: Math.round(questionBox.y - statusBarBox.y - statusBarBox.height),
          end: Math.round(questionBox.y + questionBox.height),
        };
      })
      .toEqual({ gap: 0, end: viewport.height });
    const hasScrollBar = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight,
    );
    expect(hasScrollBar).toBe(false);
  }

  await questionOf(page).getByRole("link", { name: "What is counted" }).focus();
  await page.keyboard.press("Tab");
  await expect(answerButton(page, "Accept")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(answerButton(page, "No thanks")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(questionOf(page)).toHaveCount(0);
  // The editor has its whole window again.
  await expect
    .poll(async () => {
      const statusBarBox = (await page.getByTestId("status-bar").boundingBox())!;
      return Math.round(statusBarBox.y + statusBarBox.height);
    })
    .toBe(740);
});

test("WS-11.2 the tour does not ask", async ({ context, page }) => {
  await watchOtherSites(context);
  await page.goto(`${appBasePath}/tour`);
  await expect(page.locator("[data-tour-step]")).toBeVisible();
  await waitForIdleApp(page);
  await expect(questionOf(page)).toHaveCount(0);
});

test("WS-11.2 a browser with Global Privacy Control is not asked, and Preferences says why", async ({
  context,
  page,
}) => {
  const sentRequests = await watchOtherSites(context);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  await page.goto(listAddress);
  await waitForIdleApp(page);
  await expect(questionOf(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Preferences" }).click();
  await expect(preferencesDialog(page)).toContainText("Your browser sends Global Privacy Control.");
  await expect(choiceSwitch(page)).toHaveCount(0);
  expect(addressesOf(sentRequests)).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [windowName, viewport] of [
    ["phone", { width: 360, height: 740 }],
    ["desktop", { width: 1280, height: 800 }],
  ] as const) {
    test(`WS-11.2 the question is seen whole on a ${windowName} in ${colorScheme}, and axe finds nothing on it`, async ({
      context,
      page,
    }, testInfo) => {
      await watchOtherSites(context);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      // Kept in the job's artifact (ci.yml), for a person to look at.
      const keepPicture = (pageName: string) =>
        page.screenshot({
          path: testInfo.outputPath(
            `usage-question-app-${pageName}-${windowName}-${colorScheme}.png`,
          ),
        });
      await page.goto(listAddress);
      await expect(questionOf(page)).toBeInViewport({ ratio: 1 });
      const [accept, decline] = [answerButton(page, "Accept"), answerButton(page, "No thanks")];
      expect(await accept.getAttribute("class")).toBe(await decline.getAttribute("class"));
      expect((await accept.boundingBox())!.y).toBe((await decline.boundingBox())!.y);
      await keepPicture("start-page");
      const results = await new AxeBuilder({ page })
        .include("[data-usage-question]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);

      await page.getByRole("button", { name: "Blog", exact: true }).click();
      await waitForCanvas(page);
      await expect(questionOf(page)).toBeInViewport({ ratio: 1 });
      await keepPicture("editor");
    });
  }
}

test("WS-11.3 Preferences changes the choice at once and deletes the cookies", async ({
  context,
  page,
}) => {
  await watchOtherSites(context);
  await createEmptyDiagram(page, { listAddress, diagramName: "Shop" });
  await answerButton(page, "Accept").click();
  await expect.poll(() => cookieNames(context)).toEqual(["_ga", "_ga_FIXTURE"]);
  await expect.poll(() => countedNames(page)).toEqual(["diagram editor"]);

  await openPreferences(page);
  await expect(choiceSwitch(page)).toBeChecked();
  await choiceSwitch(page).uncheck();
  await expect.poll(() => cookieNames(context)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as Handed)["ga-disable-G-FIXTURE"])).toBe(
    true,
  );
  expect(await page.evaluate((name) => localStorage.getItem(name), choiceEntryName)).toBe(
    "declined",
  );
  await closePreferences(page);
  await expect(questionOf(page)).toHaveCount(0);
  await saveInBrowser(page);
  expect(await countedNames(page)).toEqual(["diagram editor"]);

  await openPreferences(page);
  await choiceSwitch(page).check();
  await expect.poll(() => countedNames(page)).toEqual(["diagram editor", "diagram editor"]);
});

test("WS-11.4 nothing of a diagram reaches Google: not its name, id, content or a link's text", async ({
  context,
  page,
}) => {
  test.slow();
  const sentRequests = await watchOtherSites(context);
  await withoutFileSystemAccess(page);
  await agreeBeforeVisit(page);
  const handedOver: string[] = [];
  const secretIds: string[] = [];

  // A new diagram, filled, renamed, saved and exported.
  secretIds.push(await createEmptyDiagram(page, { listAddress, diagramName: "Zebrafish plans" }));
  await importReading(
    await choosePastedText(
      page,
      [
        "CREATE TABLE quokka_wages (",
        "  id bigint PRIMARY KEY,",
        "  narwhal_rate numeric DEFAULT 4217",
        ");",
        "COMMENT ON TABLE quokka_wages IS 'Axolotl only';",
      ].join("\n"),
    ),
  );
  await importReading(
    await choosePastedText(
      page,
      "Table pangolin_debts {\n  id bigint [pk]\n}\n\nNote okapi_note {\n  'Capybara merger'\n}\n",
    ),
  );
  await renameDiagram(page, "Wombat takeover");
  await saveInBrowser(page);
  await downloadWithSaveAs(page);
  await downloadBytes(page, await openExportWithFormat(page, "JSON"));
  // The start page may be left before it was idle, and then is not counted.
  await expect
    .poll(async () => (await countedNames(page)).filter((name) => name !== "diagram list").sort())
    .toEqual([
      "diagram created: postgresql",
      "diagram editor",
      "diagram exported: json",
      "diagram imported: dbml",
      "diagram imported: sql",
      "diagram saved: browser",
      "diagram saved: download",
    ]);
  handedOver.push(await handedOverText(page));

  // A link that holds a schema, and an address with more in it.
  await page.goto(
    `${listAddress}?customer=Meerkat${linkHash("ddl", "CREATE TABLE tapir_salaries (id int PRIMARY KEY);")}`,
  );
  await expect(page).toHaveURL(/\/d\/[^/?#]+$/);
  await expect.poll(() => countedNames(page)).toContain("shared link opened: ddl");
  await expect.poll(() => countedNames(page)).toContain("diagram editor");
  secretIds.push(new URL(page.url()).pathname.split("/").at(-1)!);
  handedOver.push(await handedOverText(page));

  // Its own address, as a bookmark has it.
  await page.goto(`${appBasePath}/d/${secretIds[0]}?table=quokka_wages`);
  await waitForCanvas(page);
  await expect.poll(() => countedNames(page)).toContain("diagram editor");
  handedOver.push(await handedOverText(page));

  const everythingSent = [...handedOver, ...sentRequests.map(({ text }) => text)].join("\n");
  const secretWords =
    /zebrafish|quokka|narwhal|4217|axolotl|pangolin|okapi|capybara|wombat|meerkat|tapir|customer/i;
  expect(everythingSent).not.toMatch(secretWords);
  for (const secretId of secretIds) {
    expect(everythingSent).not.toContain(secretId);
  }
  expect([...new Set(addressesOf(sentRequests))]).toEqual([containerAddress]);
});

test("WS-11.4 a page and an action are handed over with the site's version and nothing more", async ({
  context,
  page,
}) => {
  await watchOtherSites(context);
  await agreeBeforeVisit(page);
  await page.goto(`${appBasePath}/tools/sql-formatter?text=secret#secret`);
  await expect.poll(() => countedNames(page)).toEqual(["tools: sql formatter"]);
  const pages = (JSON.parse(await handedOverText(page)) as Handed[]).filter(
    ({ event }) => event === "page_counted",
  );
  expect(pages).toEqual([
    {
      event: "page_counted",
      page_name: "tools: sql formatter",
      page_address: "https://dbtablesketch.com/app/tools/sql-formatter/",
      page_referrer: "https://dbtablesketch.com/",
      site_version: "beta",
    },
  ]);

  await page.goto(`${appBasePath}/tour`);
  await expect.poll(() => countedNames(page)).toEqual(["tour", "tour started: "]);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect
    .poll(() => countedNames(page))
    .toEqual(["tour", "tour started: ", "app installed: "]);
});

test("WS-11.2 a container that does not load breaks nothing and says nothing", async ({
  context,
  page,
}) => {
  await context.route(/googletagmanager/, (route) => route.abort());
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await agreeBeforeVisit(page);
  await createEmptyDiagram(page, { listAddress, diagramName: "Shop" });
  await saveInBrowser(page);
  await expect.poll(() => countedNames(page)).toContain("diagram saved: browser");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
