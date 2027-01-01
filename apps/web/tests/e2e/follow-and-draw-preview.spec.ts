// Following a person and drawing together in the design preview (RT-08, RT-09): `?show=following` follows
// one of eight, two of whom follow this person, and `?show=drawing-together` presents while others share
// their drawings; `&still` stops them. The pictures are to look at: CI keeps them for a day (ci.yml,
// e2e), and they are compared with nothing.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { paletteOptions, searchInPalette } from "./switch-diagram-pages";

const wide = { width: 1600, height: 1000 };
const phone = { width: 390, height: 844 };

const frame = (page: Page) => page.locator("[data-following-frame]");
const avatarOf = (page: Page, userId: string) => page.locator(`[data-person-avatar="${userId}"]`);
const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const shareToggle = (page: Page) => bar(page).getByRole("button", { name: "Share my drawings" });
const drawingsOf = (page: Page, userId: string) =>
  page.locator(`[data-others-drawings="${userId}"] [data-drawing]`);
const ownDrawings = (page: Page) => page.locator("[data-presentation-drawings] [data-drawing]");

async function openFollowing(page: Page, isStill = true): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=following${isStill ? "&still" : ""}`);
  await expect(frame(page)).toBeVisible();
}

async function openDrawingTogether(page: Page, more = "&still"): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=drawing-together${more}`);
  await expect(shareToggle(page)).toBeVisible();
  await expect(drawingsOf(page, "sara")).toHaveCount(4);
}

/** Pictures in both themes on a wide screen and on a phone. */
async function takePictures(page: Page, name: string): Promise<void> {
  for (const [screen, viewport] of Object.entries({ wide, phone })) {
    await page.setViewportSize(viewport);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.screenshot({
        path: `test-results/pictures/${name}-${screen}-${colorScheme}.png`,
        animations: "disabled",
      });
    }
  }
}

/** Whether the frame's name and Stop lie over the bar. */
async function doesFrameCoverBar(page: Page): Promise<boolean> {
  const [name, tools] = await Promise.all([
    frame(page).locator("> div").boundingBox(),
    bar(page).boundingBox(),
  ]);
  return name!.y + name!.height > tools!.y;
}

test.describe("on a wide screen", () => {
  test.use({ viewport: wide });

  test("RT-08.1 a click on an avatar follows, and a second one stops", async ({ page }) => {
    await openFollowing(page);
    await expect(frame(page)).toContainText("Following Sara Example");
    await expect(avatarOf(page, "sara")).toHaveAttribute("aria-pressed", "true");
    await avatarOf(page, "omar").click();
    await expect(frame(page)).toContainText("Following Omar Sample");
    await expect(avatarOf(page, "sara")).toHaveAttribute("aria-pressed", "false");
    await avatarOf(page, "omar").press("Enter");
    await expect(frame(page)).toHaveCount(0);
    await page.getByRole("button", { name: "+3 more people here" }).click();
    await page.getByRole("menuitem", { name: "Cleo Example" }).click();
    await expect(frame(page)).toContainText("Following Cleo Example");
    await expect(frame(page)).toContainText("In the docs now");
  });

  test("RT-08.1 the command palette follows a person, and stops", async ({ page }) => {
    await openFollowing(page);
    await searchInPalette(page, "Follow");
    const option = (label: string) => paletteOptions(page).filter({ hasText: label });
    await expect(option("Follow Omar Sample")).toHaveCount(1);
    // She follows this person.
    await expect(option("Follow Lina Guest")).toHaveCount(0);
    await option("Follow Omar Sample").click();
    await expect(frame(page)).toContainText("Following Omar Sample");
    await searchInPalette(page, "Stop following");
    await option("Stop following Omar Sample").click();
    await expect(frame(page)).toHaveCount(0);
  });

  test("RT-08.2 the canvas moves with the followed person", async ({ page }) => {
    await openFollowing(page, false);
    const users = page.locator('[data-table-node="users"]').first();
    const placeOf = async () => (await users.boundingBox())?.x;
    const before = await placeOf();
    await expect.poll(placeOf).not.toBe(before);
    await expect(frame(page)).toBeVisible();
  });

  test("RT-08.3 Stop, Escape and a zoom of one's own end following", async ({ page }) => {
    await openFollowing(page);
    await frame(page).getByRole("button", { name: "Stop following Sara Example" }).click();
    await expect(frame(page)).toHaveCount(0);

    await avatarOf(page, "sara").click();
    await expect(frame(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(frame(page)).toHaveCount(0);

    await avatarOf(page, "sara").click();
    await expect(frame(page)).toBeVisible();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(frame(page)).toHaveCount(0);
  });

  test("RT-08.3 selecting goes on while following", async ({ page }) => {
    await openFollowing(page);
    const orders = page.locator('[data-table-node="orders"]').first();
    await orders.click({ position: { x: 60, y: 6 } });
    await expect(orders.locator("[data-table-corner-mark]")).toHaveCount(4);
    await expect(frame(page)).toBeVisible();
    // The first Escape is the selection's.
    await page.keyboard.press("Escape");
    await expect(orders.locator("[data-table-corner-mark]")).toHaveCount(0);
    await expect(frame(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(frame(page)).toHaveCount(0);
  });

  test("RT-08.5 the followers are counted, and cannot be followed", async ({ page }) => {
    await openFollowing(page);
    const followers = page.getByRole("button", {
      name: "2 people follow you: Lina Guest, Bea Member",
    });
    await expect(followers).toHaveText("2");
    await followers.hover();
    await expect(page.getByText("2 people follow you", { exact: true })).toBeVisible();

    await expect(avatarOf(page, "lina")).toHaveAttribute("aria-disabled", "true");
    await avatarOf(page, "lina").hover();
    await expect(page.getByText("Follows you", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "+3 more people here" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Follows Lina Guest, who follows you" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  test("RT-08.5 the presentation bar has the number of the followers too", async ({ page }) => {
    await openFollowing(page);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    const followers = bar(page).getByRole("button", {
      name: "2 people follow you: Lina Guest, Bea Member",
    });
    await expect(followers).toHaveText("2");
    await followers.focus();
    await expect(bar(page).locator("[data-slot=tooltip-content]")).toContainText("Bea Member");
  });

  test("RT-08.4 Stop presenting ends following too, as Escape does", async ({ page }) => {
    await openDrawingTogether(page, "&following&still");
    await expect(frame(page)).toBeVisible();
    await bar(page).getByRole("button", { name: "Stop presenting" }).click();
    await expect(bar(page)).toHaveCount(0);
    await expect(frame(page)).toHaveCount(0);
  });

  test("RT-08 the preview passes axe in both themes and is there to look at", async ({ page }) => {
    await openFollowing(page);
    await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=following");
    await takePictures(page, "following");
  });

  test("RT-09.1 the toggle is off when presenting starts, and works by keyboard", async ({
    page,
  }) => {
    await openDrawingTogether(page);
    await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
    await shareToggle(page).focus();
    await expect(bar(page).locator("[data-slot=tooltip-content]")).toHaveText("Share my drawings");
    await page.keyboard.press("Enter");
    await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "true");
    await bar(page).getByRole("button", { name: "Stop presenting" }).click();
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
  });

  test("RT-09.2 the others' drawings show, a text as text, and a laser with its name", async ({
    page,
  }) => {
    await openDrawingTogether(page);
    await expect(drawingsOf(page, "sara").filter({ hasText: "<b>still</b> used?" })).toHaveCount(1);
    await expect(page.locator('[data-others-drawings="omar"] [data-laser-dot]')).toHaveCount(1);
    await expect(page.locator('[data-other-laser="omar"]')).toHaveText("Omar Sample");
    // Where somebody's pen or laser is, there is no pointer besides.
    await expect(page.locator('[data-other-pointer="omar"]')).toHaveCount(0);
    await expect(page.locator('[data-other-pointer="lina"]')).toHaveCount(1);
  });

  test("RT-09.4 Clear all leaves the drawings of the others", async ({ page }) => {
    await openDrawingTogether(page);
    await expect(bar(page).getByRole("button", { name: "Clear all drawings" })).toBeDisabled();
    await bar(page).getByRole("radio", { name: "Pen", exact: true }).click();
    await page.mouse.click(800, 200);
    await expect(ownDrawings(page)).toHaveCount(1);
    await bar(page).getByRole("button", { name: "Clear all drawings" }).click();
    await expect(ownDrawings(page)).toHaveCount(0);
    await expect(drawingsOf(page, "sara")).toHaveCount(4);
  });

  test("RT-09.5 the bar says who shares, and a screen reader hears it", async ({ page }) => {
    await openDrawingTogether(page);
    await expect(bar(page).locator("[data-drawing-sharers]")).toHaveText(
      "Sara Example and Omar Sample share their drawings",
    );
    await expect(bar(page).locator("[data-sharers-announcement]")).toHaveText(
      "Sara Example and Omar Sample started sharing drawings.",
    );
  });

  test("RT-09.5 a screen reader hears somebody who starts later", async ({ page }) => {
    await openDrawingTogether(page, "");
    // Lina begins after eight seconds.
    await expect(bar(page).locator("[data-sharers-announcement]")).toHaveText(
      "Lina Guest started sharing drawings.",
      { timeout: 15_000 },
    );
  });

  test("RT-09.7 the bar says when there are too many drawings to share", async ({ page }) => {
    await openDrawingTogether(page);
    await shareToggle(page).click();
    await bar(page).getByRole("radio", { name: "Pen", exact: true }).click();
    const tooMany = bar(page).getByRole("alert");
    for (let count = 0; count < 10; count += 1) {
      await page.mouse.click(700 + count * 20, 200);
    }
    await expect(ownDrawings(page)).toHaveCount(10);
    await expect(tooMany).toHaveText("");
    await page.mouse.click(920, 200);
    await expect(tooMany).toHaveText("There are too many drawings to share.");
  });

  test("RT-09 the preview passes axe in both themes and is there to look at", async ({ page }) => {
    await openDrawingTogether(page);
    await shareToggle(page).click();
    await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=drawing-together");
    await takePictures(page, "drawing-together");
  });

  test("RT-08.4 the frame stands around a presentation too, and Escape leaves both", async ({
    page,
  }) => {
    await openDrawingTogether(page, "&following&still");
    await expect(frame(page)).toContainText("Following Sara Example");
    expect(await doesFrameCoverBar(page)).toBe(false);
    await takePictures(page, "following-a-presentation");
    expect(await doesFrameCoverBar(page)).toBe(false);
    await page.keyboard.press("Escape");
    await expect(frame(page)).toHaveCount(0);
    await expect(bar(page)).toHaveCount(0);
  });

  test("RT-08 RT-09 the preview without them has none of it", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?show=people&still`);
    await expect(avatarOf(page, "sara")).toBeVisible();
    await expect(avatarOf(page, "sara")).not.toHaveAttribute("aria-pressed");
    await expect(page.locator("[data-followers]")).toHaveCount(0);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(bar(page)).toBeVisible();
    await expect(shareToggle(page)).toHaveCount(0);
    await expect(frame(page)).toHaveCount(0);
    await expect(page.locator("[data-others-drawings]")).toHaveCount(0);
  });
});
