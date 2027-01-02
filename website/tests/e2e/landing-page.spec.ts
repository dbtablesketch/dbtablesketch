// The landing page for the first beta (WS-02, docs/plans/07-site.md): every section says only
// what the static mode editor does today. Each test opens its own page.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { exportFormats, importFormats, supportedDatabases } from "../../lib/landing/product-facts";
import { aiSteps } from "../../lib/landing/ai-steps";
import { landingQuestions } from "../../lib/landing/questions";
import { showcaseSlides } from "../../lib/landing/showcase-slides";
import { basePath, siteOrigin } from "../../playwright.config";
import { expectPathname } from "./app-deep-links";
import { usageChoiceEntryName } from "./first-visit-in-both-apps";

/** True when a URL the page loads or points a resource at belongs to this site. */
function isSiteUrl(resourceUrl: string): boolean {
  return resourceUrl.startsWith("data:") || new URL(resourceUrl).origin === siteOrigin;
}

/**
 * The host's analytics on the live site (WS-02.2, owner 2026-12-16): Cloudflare injects its Web
 * Analytics beacon, which reports without cookies. Only its script and report addresses pass.
 */
function isHostAnalyticsUrl(resourceUrl: string): boolean {
  const url = new URL(resourceUrl);
  return (
    (url.origin === "https://static.cloudflareinsights.com" &&
      url.pathname.startsWith("/beacon.min.js")) ||
    (url.origin === "https://cloudflareinsights.com" && url.pathname.startsWith("/cdn-cgi/rum"))
  );
}

/**
 * Whether this build shows a release (WS-07.2): the main build reads the real releases, so it has
 * the hero's Self-host link once a release has a Docker image, and these tests hold either way.
 */
async function hasShownRelease(page: Page): Promise<boolean> {
  return (await page.locator("section#hero").getByRole("link", { name: "Self-host" }).count()) > 0;
}

test.describe("Landing page", () => {
  test("WS-02.1 the landing page shows its sections in order", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const sectionIds = await page
      .locator("section[id]")
      .evaluateAll((sections) => sections.map((section) => section.id));
    expect(sectionIds).toEqual([
      "hero",
      "showcase",
      ...((await hasShownRelease(page)) ? ["editions"] : []),
      "how-it-works",
      "two-ways",
      "ai",
      "presentation",
      "works-with",
      "features",
      ...((await hasShownRelease(page)) ? ["work-together", "compare"] : []),
      "questions",
      "open-source",
    ]);

    // The footer comes after the last section. It sits inside the layout's main element, so it
    // is found as the footer element, not by the contentinfo landmark.
    await expect(page.locator("footer")).toHaveCount(1);
    const isFooterLast = await page.evaluate(() => {
      const openSource = document.querySelector("section#open-source");
      const siteFooter = document.querySelector("footer");
      if (!openSource || !siteFooter) {
        return false;
      }
      return Boolean(
        openSource.compareDocumentPosition(siteFooter) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
    expect(isFooterLast).toBe(true);
  });

  test("WS-02.2 every animation stops under reduced motion", async ({ page }) => {
    const runningAnimationCount = () =>
      page.evaluate(
        () =>
          document.getAnimations().filter((animation) => animation.playState === "running").length,
      );

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    await page.locator("footer").scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);

    // Without the preference the page does move, so the check above means something.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    await expect.poll(runningAnimationCount).toBeGreaterThan(0);
  });

  test("WS-02.2 the landing page loads nothing from other sites but the host's analytics and sets no cookies", async ({
    page,
    context,
  }) => {
    // A visitor who has not answered yet: a site with usage analytics asks, and loads none of it.
    await page.addInitScript((name) => localStorage.removeItem(name), usageChoiceEntryName);
    const requestedUrls: string[] = [];
    page.on("request", (request) => {
      requestedUrls.push(request.url());
    });

    await page.goto(`${basePath}/`, { waitUntil: "networkidle" });
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForLoadState("networkidle");

    expect(requestedUrls.length).toBeGreaterThan(0);
    expect(
      requestedUrls.filter(
        (requestedUrl) => !isSiteUrl(requestedUrl) && !isHostAnalyticsUrl(requestedUrl),
      ),
    ).toEqual([]);
    expect(await context.cookies()).toEqual([]);

    // The canonical address names the live site for search engines; the browser never loads it.
    const resourceUrls = await page
      .locator('script[src], link[href]:not([rel="canonical"]), img[src]')
      .evaluateAll((elements) =>
        elements.map((element) =>
          element instanceof HTMLLinkElement
            ? element.href
            : (element as HTMLScriptElement | HTMLImageElement).src,
        ),
      );
    expect(resourceUrls.length).toBeGreaterThan(0);
    expect(
      resourceUrls.filter(
        (resourceUrl) => !isSiteUrl(resourceUrl) && !isHostAnalyticsUrl(resourceUrl),
      ),
    ).toEqual([]);
  });

  test("WS-02.1 the hero opens the app", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const hero = page.locator("section").first();
    await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();

    // The badge names the release that is out and leads to what is in it.
    const badge = hero.getByTestId("release-badge");
    await expect(badge).toHaveAttribute("href", /\/changelog\/?$/);
    await expect(badge).not.toContainText("early development");

    const openTheApp = hero.getByRole("link", { name: "Open the app" });
    await expect(openTheApp).toHaveAttribute("href", /\/app\/$/);

    // Self-host is the Docker image (owner, 2026-12-12, D7): this build reads the real releases, so
    // the hero has the button only once a release has one (WS-07.9, landing-self-host.spec.ts on
    // the fixture builds). The page never mentions the GitHub Pages copy.
    const bodyText = await page.locator("body").innerText();
    if (await hasShownRelease(page)) {
      await expect(hero.getByRole("link", { name: "Self-host" })).toHaveAttribute(
        "href",
        `${basePath}/download/`,
      );
    } else {
      expect(bodyText).not.toContain("Self-host");
    }
    expect(bodyText).not.toContain("GitHub Pages");
    const pageText = bodyText.toLowerCase();
    expect(pageText).not.toContain("planned");
    expect(pageText).not.toContain("coming soon");

    await openTheApp.click();
    await expectPathname(page, `${basePath}/app/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });

  test("WS-02.1 the hero's diagram switches between canvas, code and split", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const hero = page.locator("section#hero");
    const diagram = hero.locator("[data-hero-view]");
    const wholeCode = diagram.locator('[data-hero-code="whole"]');
    const codeWindow = diagram.locator('[data-hero-code="window"]');
    await expect(diagram).toHaveAttribute("data-hero-view", "split");
    await expect(codeWindow).toBeVisible();
    await expect(wholeCode).toBeHidden();
    // The window opens at the selected table and has the rest of the schema to scroll to.
    await expect(codeWindow.getByText("Table tables {")).toBeInViewport();
    const firstLine = codeWindow.getByText("Table users {");
    await expect(firstLine).not.toBeInViewport();
    await codeWindow.evaluate((element) => element.scrollTo({ top: 0 }));
    await expect(firstLine).toBeInViewport();

    await hero.getByRole("button", { name: "Code" }).click();
    await expect(hero.getByRole("button", { name: "Code" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(wholeCode).toBeVisible();
    await expect(wholeCode).toContainText("Ref: tables.diagram_id > diagrams.id");

    await hero.getByRole("button", { name: "Canvas" }).click();
    await expect(wholeCode).toBeHidden();
    await expect(codeWindow).toBeHidden();
    await expect(diagram.getByText("owner_id", { exact: true }).first()).toBeVisible();
  });

  test("WS-02.1 the showcase shows its screenshots in the page's theme", async ({ page }) => {
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto(`${basePath}/`);
      const showcase = page.locator("section#showcase");
      await showcase.scrollIntoViewIfNeeded();
      for (const slide of showcaseSlides) {
        await showcase.getByRole("tab", { name: slide.label }).click();
        await expect(showcase.getByRole("heading", { level: 3 })).toHaveText(slide.title);
        const screenshot = showcase.getByRole("img", { name: slide.imageDescription });
        await expect(screenshot).toHaveAttribute(
          "src",
          `${basePath}/landing/${slide.id}-${theme}.webp`,
        );
        await expect
          .poll(() => screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
      }
    }
  });

  test("WS-02.1 the showcase moves on by itself until a slide is picked", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    const showcase = page.locator("section#showcase");
    const stage = showcase.locator("[data-showcase]");
    await stage.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const tabs = showcase.getByRole("tab");
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true", { timeout: 15_000 });

    await tabs.nth(3).click();
    await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
    await expect(stage).toHaveAttribute("data-showcase", "paused");
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(4)).toBeFocused();
    await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");
    await showcase.getByRole("button", { name: "Next screenshot" }).click();
    await expect(tabs.nth(5)).toHaveAttribute("aria-selected", "true");
    // After the last slide comes the first one again.
    await tabs.last().click();
    await showcase.getByRole("button", { name: "Next screenshot" }).click();
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  });

  test("WS-02.1 the text and tabs under the slides stay in place", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${basePath}/`);
      const showcase = page.locator("section#showcase");
      const placeInSection = () =>
        showcase.evaluate((section) => {
          const sectionTop = section.getBoundingClientRect().top;
          return ["[data-showcase-caption]", '[role="tablist"]'].map(
            (selector) => section.querySelector(selector)!.getBoundingClientRect().top - sectionTop,
          );
        });
      const firstPlace = await placeInSection();
      for (const slide of showcaseSlides) {
        await showcase.getByRole("tab", { name: slide.label }).click();
        await expect(showcase.getByRole("heading", { level: 3 })).toHaveText(slide.title);
        expect(await placeInSection(), `${slide.id} at ${width}`).toEqual(firstPlace);
      }
    }
  });

  test("WS-02.1 the showcase is swiped by hand on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const showcase = page.locator("section#showcase");
    const stage = showcase.locator("[data-showcase-stage]");
    await stage.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const tabs = showcase.getByRole("tab");
    const box = (await stage.boundingBox())!;
    const middleY = box.y + box.height / 2;
    const swipe = async (fromX: number, toX: number) => {
      await page.mouse.move(fromX, middleY);
      await page.mouse.down();
      await page.mouse.move(toX, middleY, { steps: 8 });
      await page.mouse.up();
    };

    await swipe(300, 100);
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await swipe(100, 300);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    // A short pull lets the slide go back to its place.
    await swipe(200, 180);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");

    // Without a Pause button here, a tap on a tab stops the slides.
    await expect(showcase.getByRole("button", { name: /the slides$/ })).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    const showcaseState = showcase.locator("[data-showcase]");
    await expect(showcaseState).toHaveAttribute("data-showcase", "playing");
    await tabs.nth(2).click();
    await expect(showcaseState).toHaveAttribute("data-showcase", "paused");
  });

  test("WS-02.1 the AI section shows asking, reviewing and applying an answer", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const ai = page.locator("section#ai");
    await expect(ai.getByRole("tab")).toHaveCount(aiSteps.length);
    // With reduced motion it stands on the review.
    await expect(ai.getByRole("tab", { name: "Review every change" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    for (const step of aiSteps) {
      await ai.getByRole("tab", { name: step.label }).click();
      await expect(ai.getByRole("tab", { name: step.label })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      if (step.screenshot !== null) {
        const screenshot = ai.getByRole("img", { name: step.imageDescription });
        await expect
          .poll(() => screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
      }
    }
    await expect(ai.locator("[data-ai-feature-list] > li:not([data-server-ai])")).toHaveCount(3);
  });

  test("WS-02.1 the presentation demo draws on the diagram and can be paused", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    const demo = page.locator("[data-presentation-demo]");
    const writtenText = demo.getByText("Every checkout starts here", { exact: true });
    await demo.evaluate((element) => element.scrollIntoView({ block: "center" }));
    // It starts over on a clean diagram, then draws again.
    await expect(writtenText).toHaveCount(0);
    await expect(writtenText).toBeVisible({ timeout: 20_000 });
    await demo.getByRole("button", { name: "Pause the presentation demo" }).click();
    await expect(demo).toHaveAttribute("data-presentation-demo", "paused");

    // With reduced motion it stands still with every drawing on it.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    await expect(demo).toHaveAttribute("data-presentation-demo", "paused");
    await expect(writtenText).toBeVisible();
    await expect(page.locator("[data-presentation-fact-list] > li")).toHaveCount(4);
  });

  test("WS-02.1 the page fits a phone, with buttons large enough to tap", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [280, 320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${basePath}/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    const hero = page.locator("section#hero");
    const showcase = page.locator("section#showcase");
    for (const target of [
      hero.getByRole("link", { name: "Open the app" }),
      showcase.getByRole("tab").first(),
    ]) {
      expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }

    // Nothing is cut off: every tab and card is inside the screen.
    for (const items of [
      showcase.getByRole("tab"),
      page.locator("[data-edition-card]"),
      page.locator("[data-feature-list] > li"),
    ]) {
      const edges = await items.evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().right),
      );
      expect(Math.max(...edges)).toBeLessThanOrEqual(390);
    }
  });

  test("WS-02.1 a shared link has a preview image", async ({ page, request }) => {
    await page.goto(`${basePath}/`);
    const imageUrl = await page.locator('meta[property="og:image"]').getAttribute("content");
    const imagePath = new URL(imageUrl ?? "").pathname;
    expect(imagePath).toBe(`${basePath}/social-preview.png`);
    expect((await request.get(imagePath)).status()).toBe(200);
  });

  test("WS-02.1 how it works lists every import and export format", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const howItWorks = page.locator("section#how-it-works");
    await expect(howItWorks.getByRole("heading", { level: 2 })).toBeVisible();

    const importItems = howItWorks.locator('[data-format-list="import"] > li');
    await expect(importItems).toHaveCount(importFormats.length);
    for (const [index, format] of importFormats.entries()) {
      await expect(importItems.nth(index)).toHaveAttribute("data-import-format", format.id);
      await expect(importItems.nth(index)).toContainText(format.name);
    }

    const exportItems = howItWorks.locator('[data-format-list="export"] [data-export-format]');
    await expect(exportItems).toHaveCount(exportFormats.length);
    for (const [index, format] of exportFormats.entries()) {
      await expect(exportItems.nth(index)).toHaveAttribute("data-export-format", format.id);
      await expect(exportItems.nth(index)).toContainText(format.name);
    }
  });

  test("WS-02.1 two ways to design shows the canvas and code mode", async ({ page }) => {
    // With reduced motion the demo stands still on the finished diagram.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const twoWays = page.locator("section#two-ways");
    await expect(twoWays.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(twoWays.locator("figure")).toHaveCount(2);

    const canvas = twoWays.locator('figure[data-two-ways="canvas"]');
    await expect(canvas.getByText("users", { exact: true })).toBeVisible();
    await expect(canvas.getByText("orders", { exact: true })).toBeVisible();

    const code = twoWays.locator('figure[data-two-ways="code"]');
    await expect(code.locator("pre")).toContainText("Table users {");
    await expect(code.locator("pre")).toContainText("Table orders {");
    await expect(code.locator("pre")).toContainText("Ref: orders.user_id > users.id");

    const sectionText = (await twoWays.innerText()).toLowerCase();
    expect(sectionText).toContain("code mode");
    expect(sectionText).toContain("dbml");
  });

  test("WS-02.1 the design demo writes what is drawn and draws what is written", async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    const demo = page.locator("[data-design-demo]");
    const canvas = demo.locator('figure[data-two-ways="canvas"]');
    const code = demo.locator('figure[data-two-ways="code"] pre');
    await demo.scrollIntoViewIfNeeded();
    await demo.evaluate((element) => element.scrollIntoView({ block: "center" }));

    // The second table is deleted, its code goes with it, and it is drawn and written again.
    await expect(code).not.toContainText("orders", { timeout: 15_000 });
    await expect(canvas.getByText("orders", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(code).toContainText("Ref: orders.user_id > users.id", { timeout: 15_000 });

    // The typed columns reach the canvas.
    await expect(canvas.getByText("status", { exact: true })).toBeVisible({ timeout: 15_000 });

    await demo.getByRole("button", { name: "Pause the demo" }).click();
    await expect(demo).toHaveAttribute("data-design-demo", "paused");
    await expect(demo.getByRole("button", { name: "Play the demo" })).toBeVisible();
  });

  test("WS-02.1 works with lists the databases as text badges", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const worksWith = page.locator("section#works-with");
    await expect(worksWith.getByRole("heading", { level: 2 })).toBeVisible();

    const databaseItems = worksWith.locator("[data-database-list] > li");
    await expect(databaseItems).toHaveCount(supportedDatabases.length);
    for (const [index, database] of supportedDatabases.entries()) {
      await expect(databaseItems.nth(index)).toHaveAttribute("data-database", database.id);
      await expect(databaseItems.nth(index)).toHaveText(database.name);
    }

    // Text only: no logos.
    await expect(worksWith.locator("img")).toHaveCount(0);
    await expect(worksWith.locator("[data-database-list] svg")).toHaveCount(0);
  });

  test("WS-02.1 picking a database changes the types on the canvas and the SQL beside it", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    const worksWith = page.locator("section#works-with");
    const canvas = worksWith.locator("figure").first();
    await expect(worksWith.locator("[data-dialect-sql]:visible")).toHaveCount(1);
    await expect(canvas).toContainText("char(36)");

    await worksWith.getByRole("button", { name: "SQL Server" }).click();
    await expect(worksWith.getByRole("button", { name: "SQL Server" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(canvas).toContainText("uniqueidentifier");
    await expect(canvas).not.toContainText("char(36)");
    await expect(worksWith.locator("[data-dialect-sql]:visible")).toContainText(
      "[public_id] uniqueidentifier NOT NULL UNIQUE",
    );
  });

  test("WS-02.1 a question opens by keyboard and leads to its docs page", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const section = page.locator("section#questions");
    const questions = landingQuestions(await hasShownRelease(page));
    await expect(section.locator("details")).toHaveCount(questions.length);
    await expect(section.locator("details[open]")).toHaveCount(0);

    for (const { id, question, answer, docsPath, docsLabel } of questions) {
      const entry = section.locator(`[data-question="${id}"]`);
      const answerText = entry.getByText(answer, { exact: true });
      await expect(entry.getByRole("heading", { level: 3 })).toHaveText(question);
      await expect(answerText).toBeHidden();
      await entry.locator("summary").press("Enter");
      await expect(answerText).toBeVisible();
      await expect(entry.getByRole("link", { name: docsLabel })).toHaveAttribute(
        "href",
        `${basePath}${docsPath}`,
      );
    }

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const results = await new AxeBuilder({ page })
        .include("section#questions")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations, colorScheme).toEqual([]);
    }

    // Open answers fit the narrowest phone too.
    await page.setViewportSize({ width: 280, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);

    const firstQuestion = section.locator("details").first();
    await firstQuestion.locator("summary").press("Enter");
    await expect(firstQuestion).not.toHaveAttribute("open");
  });

  test("WS-02.1 the features section shows six cards of working features", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const features = page.locator("section#features");
    await expect(features.getByRole("heading", { level: 2 })).toBeVisible();

    const featureCards = features.locator("[data-feature-list] > li");
    const featureIds = [
      "version-history",
      "sql-tools",
      "snapshot-links",
      "saving",
      "large-diagrams",
      "keyboard-and-themes",
    ];
    await expect(featureCards).toHaveCount(featureIds.length);
    for (const [index, featureId] of featureIds.entries()) {
      const featureCard = featureCards.nth(index);
      await expect(featureCard).toHaveAttribute("data-feature", featureId);
      await expect(featureCard.getByRole("heading", { level: 3 })).toBeVisible();
    }

    // Only what the static mode editor does today (D5, D7): no later phase.
    // Markdown for AI is a format that works today, so only its exact name may say AI.
    const markdownFormatName = exportFormats.find((format) => format.id === "markdownForAi")!.name;
    const sectionText = (await features.innerText()).replaceAll(markdownFormatName, "");
    const laterWords = [
      /self-host/i,
      /github pages/i,
      /code mode/i,
      /docker/i,
      /\bteams?\b/i,
      /real[ -]time/i,
      /\bAI\b/,
      /\bMCP\b/,
    ];
    for (const laterWord of laterWords) {
      expect(sectionText).not.toMatch(laterWord);
    }
  });
});
