// The question of the usage analytics, the pages counted after an Accept, and the page about it
// (WS-11), on the fixture build with made-up IDs. Google's script is a stand-in that sets the
// cookies the real one sets; nothing here reaches Google.
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { usageChoiceEntryName } from "./first-visit-in-both-apps";

// A visitor who has not answered yet.
test.use({ storageState: { cookies: [], origins: [] } });

const containerAddress = "https://www.googletagmanager.com/gtm.js?id=GTM-FIXTURE";

const standInForGoogle = `
document.cookie = "_ga=GA1.1.1.1; path=/";
document.cookie = "_ga_FIXTURE=GS1.1.1; path=/";
`;

/** Answers for Google, and returns every address outside the site that was asked for. */
async function watchOtherSites(context: BrowserContext): Promise<string[]> {
  const requestedAddresses: string[] = [];
  await context.route(
    (url) => url.hostname !== "127.0.0.1",
    async (route) => {
      requestedAddresses.push(route.request().url());
      await route.fulfill({ contentType: "text/javascript", body: standInForGoogle });
    },
  );
  return requestedAddresses;
}

const questionOf = (page: Page) => page.getByRole("region", { name: "Counting visits" });
const answerButton = (page: Page, name: "Accept" | "No thanks") =>
  questionOf(page).getByRole("button", { name, exact: true });

async function cookieNames(context: BrowserContext): Promise<string[]> {
  return (await context.cookies()).map((cookie) => cookie.name).sort();
}

/** Everything that was handed to the container so far, as text. */
function handedOverText(page: Page): Promise<string> {
  return page.evaluate(() =>
    JSON.stringify((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []),
  );
}

/** The pages counted so far. */
async function countedPages(page: Page): Promise<Record<string, unknown>[]> {
  const entries = JSON.parse(await handedOverText(page)) as Record<string, unknown>[];
  return entries.filter((entry) => entry.event === "page_counted");
}

function countedPage(name: string, path: string, referrer = "https://dbtablesketch.com/") {
  return {
    event: "page_counted",
    page_name: name,
    page_address: `https://dbtablesketch.com${path}`,
    page_referrer: referrer,
    site_version: "beta",
  };
}

/** Waits until the page is idle and has loaded what it loads then. */
async function waitForIdlePage(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.evaluate(
    () => new Promise<void>((resolve) => requestIdleCallback(() => resolve(), { timeout: 4000 })),
  );
  await page.waitForLoadState("networkidle");
}

test("WS-11.2 before an answer nothing is asked of Google and no cookie is set", async ({
  page,
  context,
}) => {
  const requestedAddresses = await watchOtherSites(context);
  await page.goto(`${basePath}/`);
  await expect(questionOf(page)).toBeVisible();
  await waitForIdlePage(page);
  expect(requestedAddresses).toEqual([]);
  expect(await cookieNames(context)).toEqual([]);
  expect(await handedOverText(page)).toBe("[]");
});

test("WS-11.2 both answers look the same, the keyboard reaches them and axe finds nothing", async ({
  page,
  context,
}) => {
  await watchOtherSites(context);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const accept = answerButton(page, "Accept");
    const decline = answerButton(page, "No thanks");
    await expect(accept).toBeVisible();
    expect(await accept.getAttribute("class")).toBe(await decline.getAttribute("class"));
    expect((await accept.boundingBox())!.y).toBe((await decline.boundingBox())!.y);
    expect(
      await questionOf(page).evaluate(
        (question) => question.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    const results = await new AxeBuilder({ page })
      .include("[data-usage-question]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, colorScheme).toEqual([]);
  }

  await questionOf(page).getByRole("link", { name: "What is counted" }).focus();
  await page.keyboard.press("Tab");
  await expect(answerButton(page, "Accept")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(answerButton(page, "No thanks")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(questionOf(page)).toHaveCount(0);
});

/**
 * Every whole pixel of the question is in the window. Chromium may put a sticky box a part of a pixel
 * below the window's edge, which nobody can see and `toBeInViewport({ ratio: 1 })` refuses.
 */
async function expectQuestionSeenWhole(page: Page): Promise<void> {
  await expect(questionOf(page)).toBeInViewport();
  const windowSize = page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = (await questionOf(page).boundingBox())!;
      return {
        isInHeight: Math.round(box.y) >= 0 && Math.round(box.y + box.height) <= windowSize.height,
        isInWidth: Math.round(box.x) >= 0 && Math.round(box.x + box.width) <= windowSize.width,
      };
    })
    .toEqual({ isInHeight: true, isInWidth: true });
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const [windowName, viewport] of [
    ["phone", { width: 360, height: 740 }],
    ["desktop", { width: 1280, height: 800 }],
  ] as const) {
    test(`WS-11.2 the question is seen whole on a ${windowName} in ${colorScheme}`, async ({
      page,
      context,
    }, testInfo) => {
      await watchOtherSites(context);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(`${basePath}/`);
      await expectQuestionSeenWhole(page);
      await expect(answerButton(page, "Accept")).toBeInViewport({ ratio: 1 });
      await expect(answerButton(page, "No thanks")).toBeInViewport({ ratio: 1 });
      // Kept in the job's artifact (website.yml), for a person to look at.
      await page.screenshot({
        path: testInfo.outputPath(`usage-question-website-${windowName}-${colorScheme}.png`),
      });
    });
  }
}

test("WS-11.2 on a phone the whole page can be read beside the question", async ({
  page,
  context,
}) => {
  await watchOtherSites(context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${basePath}/`);
  await expectQuestionSeenWhole(page);
  expect((await questionOf(page).boundingBox())!.height).toBeLessThan(844 / 4);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(async () => {
      const footerBox = (await page.locator("footer").boundingBox())!;
      const questionBox = (await questionOf(page).boundingBox())!;
      return Math.round(footerBox.y + footerBox.height - questionBox.y);
    })
    .toBeLessThanOrEqual(0);
});

test("WS-02.2 WS-11.4 after Accept one script loads and only names of pages are handed over", async ({
  page,
  context,
}) => {
  const requestedAddresses = await watchOtherSites(context);
  await page.goto(`${basePath}/?customer=secret-query#secret-part`, {
    referer: "http://search.example/results?words=secret-words",
  });
  await answerButton(page, "Accept").click();
  await expect(questionOf(page)).toHaveCount(0);
  await expect.poll(() => cookieNames(context)).toEqual(["_ga", "_ga_FIXTURE"]);

  await page.locator("footer").getByRole("link", { name: "Changelog" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Changelog" })).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Getting started" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();
  await expect
    .poll(() => countedPages(page))
    .toEqual([
      countedPage("home", "/", "http://search.example"),
      countedPage("changelog", "/changelog/"),
      countedPage("docs: getting-started", "/docs/getting-started/"),
    ]);
  expect(await handedOverText(page)).not.toContain("secret");
  expect(requestedAddresses).toEqual([containerAddress]);

  // The answer is kept: the next load asks nothing and counts by itself.
  await page.goto(`${basePath}/no-such-page-secret/`);
  await expect.poll(() => countedPages(page)).toEqual([countedPage("page not found", "/404/")]);
  expect(await handedOverText(page)).not.toContain("secret");
  await expect(questionOf(page)).toHaveCount(0);
});

test("WS-11.2 No thanks is kept, and nothing is loaded after it", async ({ page, context }) => {
  const requestedAddresses = await watchOtherSites(context);
  await page.goto(`${basePath}/`);
  await answerButton(page, "No thanks").click();
  await expect(questionOf(page)).toHaveCount(0);
  expect(await page.evaluate((name) => localStorage.getItem(name), usageChoiceEntryName)).toBe(
    "declined",
  );

  await page.goto(`${basePath}/docs/`);
  await waitForIdlePage(page);
  await expect(questionOf(page)).toHaveCount(0);
  expect(requestedAddresses).toEqual([]);
  expect(await cookieNames(context)).toEqual([]);
});

test("WS-11.3 the page from the footer takes the choice back at once, in every tab", async ({
  page,
  context,
}) => {
  await watchOtherSites(context);
  await page.goto(`${basePath}/`);
  await answerButton(page, "Accept").click();
  await expect.poll(() => cookieNames(context)).toEqual(["_ga", "_ga_FIXTURE"]);
  const otherTab = await context.newPage();
  await otherTab.goto(`${basePath}/docs/`);
  await expect.poll(async () => (await countedPages(otherTab)).length).toBe(1);
  // Its script has run too, so it sets no cookie after the choice is taken back.
  await otherTab.waitForLoadState("networkidle");

  await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByText("You are counted.")).toBeVisible();
  await page.getByRole("button", { name: "Stop counting me" }).click();
  await expect(page.getByText("You are not counted.")).toBeVisible();
  await expect.poll(() => cookieNames(context)).toEqual([]);
  for (const tab of [page, otherTab]) {
    await expect
      .poll(() =>
        tab.evaluate(() => (window as unknown as Record<string, unknown>)["ga-disable-G-FIXTURE"]),
      )
      .toBe(true);
  }
  const countBefore = (await countedPages(page)).length;
  await page.locator("footer").getByRole("link", { name: "Changelog" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Changelog" })).toBeVisible();
  expect(await countedPages(page)).toHaveLength(countBefore);
  await expect(questionOf(page)).toHaveCount(0);

  // And it can be given again from the same place.
  await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
  await page.getByRole("button", { name: "Count me" }).click();
  await expect(page.getByText("You are counted.")).toBeVisible();
  await expect.poll(async () => (await countedPages(page)).length).toBe(countBefore + 1);
});

test("WS-11.2 a browser with Global Privacy Control is not asked and not counted", async ({
  page,
  context,
}) => {
  const requestedAddresses = await watchOtherSites(context);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  await page.goto(`${basePath}/privacy/`);
  await expect(page.getByText("Your browser sends Global Privacy Control.")).toBeVisible();
  await waitForIdlePage(page);
  await expect(questionOf(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Count me" })).toHaveCount(0);
  expect(requestedAddresses).toEqual([]);
});

test("WS-11.6 a page says what is counted, with what, which cookies and how to change it", async ({
  page,
  context,
}) => {
  await watchOtherSites(context);
  await page.goto(`${basePath}/`);
  await questionOf(page).getByRole("link", { name: "What is counted" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  for (const heading of [
    "Your choice",
    "What is counted",
    "What is never sent",
    "Who counts, and with which cookies",
    "On your own server",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  const main = page.locator("main");
  await expect(main).toContainText("Google Analytics, which Google Tag Manager loads");
  await expect(main.getByText("_ga", { exact: true })).toBeVisible();
  await expect(main.getByText("_ga_FIXTURE", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Count me" })).toBeVisible();
});
