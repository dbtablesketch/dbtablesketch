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
    "WS-07.9 with a release the hero has Self-host and the self-host section has the Docker command",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      const selfHost = hero.getByRole("link", { name: "Self-host" });
      await expect(selfHost).toHaveAttribute("href", downloadPath);
      const footer = page.getByRole("navigation", { name: "Footer" });
      await expect(footer.getByRole("link", { name: "Download" })).toHaveAttribute(
        "href",
        downloadPath,
      );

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

      await expect(
        workTogether.getByRole("link", { name: "How to run it with Docker" }),
      ).toHaveAttribute("href", `${basePath}/docs/self-hosting/docker/`);
      await expect(page.locator('[data-question="own-server"]')).toHaveCount(1);

      const dockerCommand = await workTogether.locator("[data-self-host-command]").innerText();
      expect(dockerCommand).toContain("docker run");
      await expect(
        workTogether.getByRole("button", { name: "Copy the Docker command" }),
      ).toBeVisible();
      await expect(workTogether).toContainText("http://localhost:8080");
      // Those who prefer Compose get its file and command in place of it, and can go back.
      await workTogether.getByRole("button", { name: "Compose", exact: true }).click();
      await expect(workTogether.locator("[data-self-host-compose-file]")).toContainText(
        "services:",
      );
      await expect(workTogether.locator("[data-self-host-command]")).toHaveText(
        "docker compose up -d",
      );
      await expect(workTogether.getByRole("button", { name: "Copy compose.yaml" })).toBeVisible();
      await workTogether.getByRole("button", { name: "Docker", exact: true }).click();
      await expect(workTogether.locator("[data-self-host-command]")).toHaveText(dockerCommand);
      // Docker is the only server download the landing page names until 1.0.0.
      expect((await workTogether.innerText()).toLowerCase()).not.toContain("binar");

      // The command is the one the Download page shows, from the same source.
      await selfHost.click();
      await expect(page).toHaveURL(new RegExp(`${downloadPath}$`));
      await expect(
        page.getByTestId("docker-command").locator("[data-self-host-command]"),
      ).toHaveText(dockerCommand);
    },
  );

  test(
    "WS-02.1 the header shows the GitHub stars when there is more than one",
    { tag: "@with-release" },
    async ({ page }) => {
      // The fixture build has 1234 stars (scripts/build-fixture-sites.ts).
      await page.goto(`${basePath}/`);
      const header = page.locator("header");
      await expect(header.getByRole("link", { name: "GitHub 1.2k stars" }).first()).toBeVisible();
    },
  );

  test(
    "WS-02.1 the header shows no number for a single GitHub star",
    { tag: "@without-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const header = page.locator("header");
      await expect(header.getByRole("link", { name: "GitHub", exact: true }).first()).toBeVisible();
      await expect(page.locator("[data-star-count]")).toHaveCount(0);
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
    "WS-07.9 with a release every feature of both editions is compared in groups that open",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const compare = page.locator("section#compare");
      const allRows = compare.locator("[data-compared-feature]");
      const list = compare.getByRole("region", { name: "Every feature of both editions" });
      const tableHead = compare.getByRole("columnheader", { name: "Self-Hosted" });
      const groupButtons = list.getByRole("button");
      const groupCount = await compare.locator("[data-comparison-group]").count();
      await expect(groupButtons).toHaveCount(groupCount);

      // Only the basics are open at first, and a group opens and closes by itself.
      await expect(list.getByRole("button", { expanded: true })).toHaveCount(1);
      await expect(groupButtons.first()).toHaveAttribute("aria-expanded", "true");
      await expect(allRows.first()).toBeVisible();
      await expect(allRows.last()).toBeHidden();
      const canvasGroup = list.getByRole("button", { name: /^Canvas/ });
      const minimapRow = compare.locator('[data-compared-feature="Minimap"]');
      await canvasGroup.click();
      await expect(minimapRow).toBeVisible();
      await expect(allRows.first()).toBeVisible();
      await canvasGroup.click();
      await expect(minimapRow).toBeHidden();

      // The keyboard reaches the last row, and the head stays in view above it.
      await groupButtons.last().press("Enter");
      await list.focus();
      await page.keyboard.press("End");
      await expect(allRows.last()).toBeInViewport();
      await expect(tableHead).toBeInViewport();

      // Differences leaves out what both have in the same way.
      await compare.getByRole("button", { name: "Differences" }).click();
      await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBe(0);
      await expect(minimapRow).toHaveCount(0);
      await list.getByRole("button", { name: /^Working together/ }).click();
      await expect(
        compare.locator('[data-compared-feature="Several people edit one diagram at once"]'),
      ).toBeVisible();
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
    "WS-07.9 without a release there is no Self-host, no Docker command and no link to /download/ anywhere",
    { tag: "@without-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      await expect(hero.getByRole("link", { name: "Self-host" })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("Self-host");
      await expect(page.locator("section#work-together")).toHaveCount(0);
      await expect(page.locator("section#compare")).toHaveCount(0);
      await expect(page.locator("section#editions")).toHaveCount(0);
      await expect(page.locator("section#questions")).toHaveCount(1);
      await expect(page.locator('[data-question="own-server"]')).toHaveCount(0);
      await expect(page.locator("section#questions")).not.toContainText("server of your own");
      await expect(page.getByRole("button", { name: /^Self-Hosted/ })).toHaveCount(0);

      await expect(page.locator("[data-self-host-command]")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("docker run");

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
