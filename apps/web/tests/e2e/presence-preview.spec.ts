// Who else is here in the design preview (RT-02): `?show=people` has three others at work and
// `?show=many-people` eight; `&still` stops their pointers. The server build's tests are in
// tests/server/presence-*.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { codeText, showView } from "./code-mode-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const wide = { width: 1600, height: 1000 };

async function open(page: Page, state: "people" | "many-people", isStill = true): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=${state}${isStill ? "&still" : ""}`);
  await expect(peopleGroup(page)).toBeVisible();
  await expect(page.locator("[data-other-pointer]")).toHaveCount(3);
}

const peopleGroup = (page: Page) => page.getByRole("group", { name: "People here" });
const avatars = (page: Page) => page.locator("[data-person-avatar]");
/** Without the name in the avatar that only a screen reader reads. */
const initialsShown = (page: Page) => page.locator("[data-person-initials]");
const pointerOf = (page: Page, userId: string) => page.locator(`[data-other-pointer="${userId}"]`);
const outlinesOf = (page: Page, objectId: string) =>
  page.locator(`[data-other-selection="${objectId}"]`);

test.describe("on a wide screen", () => {
  test.use({ viewport: wide });

  test("RT-02.1 the preview shows an avatar with initials for each other person", async ({
    page,
  }) => {
    await open(page, "people");
    await expect(initialsShown(page)).toHaveText(["SE", "OS", "LG"]);
    await expect(page.getByRole("button", { name: "Sara Example, editing" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Omar Sample, viewing" })).toBeVisible();
    await page.getByRole("button", { name: "Lina Guest, viewing" }).hover();
    await expect(page.getByText("Can comment · Guest")).toBeVisible();
  });

  test("RT-02.1 more than five people are five avatars and a menu with the rest", async ({
    page,
  }) => {
    await open(page, "many-people");
    await expect(initialsShown(page)).toHaveText(["SE", "OS", "LG", "F", "?"]);
    await expect(page.getByRole("button", { name: "Somebody, viewing" })).toBeVisible();
    await page.getByRole("button", { name: "+3 more people here" }).click();
    await expect(page.getByRole("menuitem")).toHaveCount(3);
    await expect(
      page.getByRole("menuitem", { name: "Gus Guest, viewing, Can view · Guest" }),
    ).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, "the menu of more people", true);
  });

  test("RT-02.5 an avatar and a menu item say when their person is not at the canvas", async ({
    page,
  }) => {
    await open(page, "many-people");
    await expect(avatars(page).first()).toHaveAttribute("aria-disabled", "false");
    const finn = page.getByRole("button", { name: "Finn, editing" });
    await expect(finn).toHaveAttribute("aria-disabled", "true");
    await finn.hover();
    await expect(page.getByText("Not at the canvas now", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "+3 more people here" }).click();
    const cleo = page.getByRole("menuitem", {
      name: "Cleo Example, editing, Not at the canvas now",
    });
    await expect(cleo).toHaveAttribute("aria-disabled", "true");
  });

  test("RT-02.9 the avatars and the menu are reached and used by keyboard", async ({ page }) => {
    await open(page, "many-people");
    await avatars(page).first().focus();
    for (const name of ["Omar Sample, viewing", "Lina Guest, viewing", "Finn, editing"]) {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "+3 more people here" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  });

  test("RT-02.9 the preview with people passes axe in both themes", async ({ page }) => {
    await open(page, "people");
    await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=people");
  });

  test("RT-02.2 a pointer keeps its place in the diagram and its size at another zoom", async ({
    page,
  }) => {
    await open(page, "people");
    const measure = async () => {
      const [arrow, users] = await Promise.all([
        pointerOf(page, "lina").locator("svg").boundingBox(),
        page.locator('[data-table-node="users"]').first().boundingBox(),
      ]);
      const zoom = users!.width / 240;
      return {
        // `users` is at 40, 70 and the pointer at 190, 330.
        x: Math.round((arrow!.x - users!.x) / zoom),
        y: Math.round((arrow!.y - users!.y) / zoom),
        arrowWidth: Math.round(arrow!.width),
        zoom,
      };
    };
    const before = await measure();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => (await measure()).zoom).toBeGreaterThan(before.zoom + 0.02);
    const after = await measure();
    for (const { x, y, arrowWidth } of [before, after]) {
      expect(Math.abs(x - 150)).toBeLessThanOrEqual(2);
      expect(Math.abs(y - 260)).toBeLessThanOrEqual(2);
      expect(arrowWidth).toBe(16);
    }
  });

  test("RT-02.3 what the others selected has their outline and name and takes no click", async ({
    page,
  }) => {
    await open(page, "people");
    for (const objectId of [
      "note-review-key",
      "order_items.product_id->products.id",
      "users.email",
      "supply",
    ]) {
      await expect(outlinesOf(page, objectId)).toHaveCount(1);
    }
    // Two people on one table: one outline inside the other, and both names.
    const [inner, outer] = await Promise.all([
      outlinesOf(page, "orders").nth(0).boundingBox(),
      outlinesOf(page, "orders").nth(1).boundingBox(),
    ]);
    expect(outer!.x).toBeLessThan(inner!.x);
    expect(outer!.width).toBeGreaterThan(inner!.width);
    await expect(page.locator('[data-other-selection-names="orders"] span')).toHaveText([
      "Sara Example",
      "Omar Sample",
    ]);
    const orders = page.locator('[data-table-node="orders"]').first();
    await orders.click({ position: { x: 60, y: 6 } });
    await expect(orders.locator("[data-table-corner-mark]")).toHaveCount(4);
  });

  test("RT-02.4 the others' cursors are in the code, and Show other cursors takes them away", async ({
    page,
  }) => {
    await open(page, "people");
    await showView(page, "Split");
    const cursors = codeText(page).locator("[data-code-cursor]");
    await expect(cursors).toHaveCount(2);
    await expect(codeText(page).locator("[data-code-selection=sara]")).toHaveText("Table orders");
    await expect(cursors.locator("[data-name='Omar Sample']")).toHaveCount(1);
    await expectNoAxeViolationsInBothThemes(page, "the code with other cursors");

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    const item = page.getByRole("menuitemcheckbox", { name: "Show other cursors" });
    await expect(item).toBeChecked();
    await item.click();
    await expect(cursors).toHaveCount(0);
    await expect(page.locator("[data-other-pointer]")).toHaveCount(0);
    await expect(outlinesOf(page, "supply")).toHaveCount(1);
    await expect(initialsShown(page)).toHaveCount(3);
  });

  test("RT-02.9 a pointer glides, and jumps with reduced motion", async ({ page }) => {
    await open(page, "people", false);
    const placeOf = () =>
      pointerOf(page, "sara").evaluate((element) => (element as HTMLElement).style.transform);
    const firstPlace = await placeOf();
    await expect.poll(placeOf).not.toBe(firstPlace);
    const glideTime = () =>
      pointerOf(page, "sara").evaluate((element) => {
        const { transitionProperty, transitionDuration } = getComputedStyle(element);
        return transitionProperty === "none" ? "none" : transitionDuration;
      });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await glideTime()).toBe("0.08s");
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await glideTime()).toBe("none");
  });

  test("RT-02 the preview without people has none", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await expect(page.locator('[data-table-node="users"]').first()).toBeVisible();
    await expect(peopleGroup(page)).toHaveCount(0);
    await expect(page.locator("[data-other-pointer], [data-other-selection]")).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    await expect(
      page.getByRole("menuitemcheckbox", { name: /Minimap|Memory/ }).first(),
    ).toBeVisible();
    await expect(page.getByRole("menuitemcheckbox", { name: "Show other cursors" })).toHaveCount(0);
  });
});

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 360, height: 700 },
]) {
  test.describe(`at a width of ${viewport.width}`, () => {
    test.use({ viewport });

    test("RT-02.1 the avatars are one button with everybody in its menu", async ({ page }) => {
      await open(page, "people");
      const button = page.getByRole("button", { name: "3 here" });
      await expect(button).toBeVisible();
      await expect(avatars(page).first()).toBeHidden();
      const isWiderThanScreen = await page
        .locator('[data-editor-region="top-bar"]')
        .evaluate((bar) => bar.scrollWidth > bar.clientWidth);
      expect(isWiderThanScreen).toBe(false);
      await button.click();
      await expect(page.getByRole("menuitem")).toHaveCount(3);
    });
  });
}
