// The landing page's self-hosting (WS-07.9) on D2's fixture builds: `with-release` shows the beta
// of scripts/fixtures/releases/beta-with-manifest.json, which has a Docker image, and
// `without-release` has no release, so its landing page is the first beta's (WS-02.1).
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { docsPageOrder } from "../../lib/docs/docs-page-order";
import { serverSlides, showcaseSlides } from "../../lib/landing/showcase-slides";
import { basePath } from "../../playwright.config";

const wikiFolder = join(import.meta.dirname, "..", "..", "..", "docs", "wiki");
const downloadPath = `${basePath}/download/`;

test.describe("Landing page self-hosting", () => {
  test(
    "WS-07.9 with a release the hero has Self-host and the quick start has a Docker tab",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      const selfHost = hero.getByRole("link", { name: "Self-host" });
      await expect(selfHost).toHaveAttribute("href", downloadPath);

      const workTogether = page.locator("section#work-together");
      await expect(workTogether.locator("[data-server-feature-list] > li")).toHaveCount(6);
      await expect(workTogether.getByRole("link", { name: "Run your own server" })).toHaveAttribute(
        "href",
        downloadPath,
      );

      // The page says which of the two apps has what, so nobody looks for a server's features here.
      await expect(page.locator('section#showcase [data-edition="browser"]')).toBeVisible();
      const editions = page.locator("section#editions");
      await expect(editions.getByText("Free", { exact: true })).toHaveCount(2);
      const discussionsChip = { hasText: "Discussions" };
      await expect(
        editions.locator('[data-edition-features="browser"] li').filter(discussionsChip),
      ).toHaveCount(0);
      await expect(
        editions.locator('[data-edition-features="server"] li').filter(discussionsChip),
      ).toHaveCount(1);

      const quickStart = page.locator("section#quick-start");
      const tabList = quickStart.getByRole("tablist");
      await expect(tabList).toBeVisible();
      const tabs = tabList.getByRole("tab");
      await expect(tabs).toHaveText(["browser", "docker"]);
      const browserTab = tabList.getByRole("tab", { name: "browser" });
      const dockerTab = tabList.getByRole("tab", { name: "docker" });
      await expect(browserTab).toHaveAttribute("aria-selected", "true");
      await expect(browserTab).toHaveAttribute("aria-controls", "quick-start-panel-browser");
      await expect(quickStart.getByRole("tabpanel")).toHaveCount(1);
      await expect(quickStart.getByRole("tabpanel")).toHaveAttribute(
        "data-quick-start-panel",
        "browser",
      );
      await expect(
        quickStart.getByRole("tabpanel").getByRole("link", { name: "Open the app" }),
      ).toBeVisible();

      // Arrow keys move between the tabs and show each one's panel.
      await browserTab.focus();
      await page.keyboard.press("ArrowRight");
      await expect(dockerTab).toBeFocused();
      await expect(dockerTab).toHaveAttribute("aria-selected", "true");
      await expect(browserTab).toHaveAttribute("aria-selected", "false");
      const dockerPanel = quickStart.locator("#quick-start-panel-docker");
      await expect(dockerPanel).toBeVisible();
      await expect(quickStart.locator("#quick-start-panel-browser")).toBeHidden();
      const quickStartDockerCommand = (
        await dockerPanel.locator("[data-quick-start-command]").first().innerText()
      )
        .replace(/^\$\s*/, "")
        .trim();
      await expect(dockerPanel).toContainText("Open http://localhost:8080, where setup starts.");

      await page.keyboard.press("ArrowRight");
      await expect(browserTab).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(dockerTab).toBeFocused();
      await page.keyboard.press("Home");
      await expect(browserTab).toBeFocused();
      await page.keyboard.press("End");
      await expect(dockerTab).toBeFocused();

      // Docker is the only server download the landing page names until 1.0.0.
      expect((await quickStart.innerText()).toLowerCase()).not.toContain("binar");

      // Clicking a tab selects it too.
      await browserTab.click();
      await dockerTab.click();
      await expect(dockerPanel).toBeVisible();

      // The Docker tab's command is the one the Download page shows, from the same source.
      await selfHost.click();
      await expect(page).toHaveURL(new RegExp(`${downloadPath}$`));
      await expect(page.getByTestId("docker-command-text")).toHaveText(quickStartDockerCommand);
    },
  );

  test(
    "WS-07.9 with a release the showcase switches to the server, which has the app's slides and more",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await page.goto(`${basePath}/`);
      const showcase = page.locator("section#showcase");
      const tabs = showcase.getByRole("tab");
      await expect(tabs).toHaveCount(showcaseSlides.length);
      await expect(showcase.locator('[data-edition="browser"]')).toBeVisible();

      await showcase.getByRole("button", { name: /^Self-Hosted/ }).click();
      await expect(tabs).toHaveCount(serverSlides.length + showcaseSlides.length);
      for (const slide of serverSlides) {
        await showcase.getByRole("tab", { name: slide.label, exact: true }).click();
        await expect(showcase.locator('[data-edition="server"]')).toBeVisible();
        const screenshot = showcase.getByRole("img", { name: slide.imageDescription });
        await expect(screenshot).toHaveAttribute(
          "src",
          `${basePath}/landing/${slide.id}-light.webp`,
        );
        await expect
          .poll(() => screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
      }
      await showcase.getByRole("tab", { name: "Canvas", exact: true }).click();
      await expect(showcase.locator('[data-edition="both"]')).toBeVisible();

      await showcase.getByRole("button", { name: /^Browser/ }).click();
      await expect(tabs).toHaveCount(showcaseSlides.length);
    },
  );

  test(
    "WS-07.9 with a release the team demo plays in view and can be paused",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(`${basePath}/`);
      const demo = page.locator("[data-team-demo]");
      await demo.evaluate((element) => element.scrollIntoView({ block: "center" }));
      // It starts over without the added columns, then each person adds one.
      await expect(demo.getByText("total", { exact: true })).toHaveCount(0);
      await expect(demo.getByText("name", { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(demo.getByText("total", { exact: true })).toBeVisible({ timeout: 15_000 });
      await demo.getByRole("button", { name: "Pause the team demo" }).click();
      await expect(demo).toHaveAttribute("data-team-demo", "paused");

      // With reduced motion it stands still on the finished picture.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${basePath}/`);
      await expect(demo).toHaveAttribute("data-team-demo", "paused");
      await expect(demo.getByText("total", { exact: true })).toBeVisible();
    },
  );

  test(
    "WS-07.9 with a release every quick start panel shows without JavaScript",
    { tag: "@with-release" },
    async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(`${basePath}/`);
      const quickStart = page.locator("section#quick-start");
      for (const panelId of ["browser", "docker"]) {
        await expect(quickStart.locator(`#quick-start-panel-${panelId}`)).toBeVisible();
      }
      await expect(quickStart.locator("#quick-start-panel-docker")).toContainText("docker run");
      await context.close();
    },
  );

  test(
    "WS-07.9 without a release there is no Self-host, one Browser panel and no link to /download/ anywhere",
    { tag: "@without-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      await expect(hero.getByRole("link", { name: "Self-host" })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("Self-host");
      await expect(page.locator("section#work-together")).toHaveCount(0);
      await expect(page.locator("section#editions")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Self-Hosted/ })).toHaveCount(0);

      const quickStart = page.locator("section#quick-start");
      await expect(quickStart.getByRole("tablist")).toHaveCount(0);
      const tabs = quickStart.locator("[data-quick-start-tab]");
      await expect(tabs).toHaveCount(1);
      await expect(tabs).toHaveText("browser");
      expect(await quickStart.innerText()).not.toContain("Docker");
      await expect(quickStart.locator('[data-quick-start-steps="browser"] > li')).toHaveCount(3);

      const pagePaths = [
        `${basePath}/`,
        `${basePath}/changelog/`,
        ...docsPageOrder(wikiFolder).map((docsPath) => `${basePath}${docsPath}`),
      ];
      for (const pagePath of pagePaths) {
        const response = await page.goto(pagePath);
        expect(response?.status(), pagePath).toBe(200);
        await expect(page.locator('a[href*="/download"]'), pagePath).toHaveCount(0);
      }
    },
  );
});
