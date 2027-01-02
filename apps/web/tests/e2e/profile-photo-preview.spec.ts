// The photo for the avatar in the design preview (AC-07): how a chosen file becomes the small photo, the
// section on the account page, and the avatars wherever a name has one. The fixtures have four bands,
// red, green, yellow and blue, of which the middle square keeps the green and the yellow one.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { pressTab } from "./browser-abilities";
import { accessEntry } from "./manage-access-people-pages";
import { openManageAccess, shareButton } from "./manage-access-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";
import { userRow } from "./users-pages";

const previewAddress = `${basePath}/design-preview/profile-photo`;
const largestFileBytes = 5 * 1024 * 1024;

const fixturePath = (name: string) =>
  fileURLToPath(new URL(`./profile-photo-fixtures/${name}`, import.meta.url));

const section = (page: Page) => page.getByRole("region", { name: "Photo", exact: true });
const photo = (page: Page) => section(page).locator("img");
const menuPhoto = (page: Page) => page.locator("[data-account-menu] img");
const button = (page: Page, name: string) => section(page).getByRole("button", { name });

async function open(page: Page, state: "none" | "photo" | "refused" | "not-loaded") {
  await page.goto(`${previewAddress}/${state}`);
  await expect(section(page)).toBeVisible();
}

/** Chooses a file as a person does, through the button. */
async function choose(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  const chooserOpened = page.waitForEvent("filechooser");
  await section(page)
    .getByRole("button", { name: /^(Upload|Change) photo$/ })
    .click();
  await (await chooserOpened).setFiles(file);
}

type ColorName = "red" | "green" | "yellow" | "blue" | "white" | "another";

/** What the photo that shows is: its type and sizes, and the colors at places from 0 to 1. */
async function readPhoto(page: Page, places: { x: number; y: number }[]) {
  await expect(photo(page)).toHaveAttribute("src", /^blob:/);
  const { pixels, ...facts } = await photo(page).evaluate(async (image, wantedPlaces) => {
    const blob = await (await fetch((image as HTMLImageElement).src)).blob();
    const picture = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(picture, 0, 0);
    return {
      type: blob.type,
      byteCount: blob.size,
      width: picture.width,
      height: picture.height,
      pixels: wantedPlaces.map(({ x, y }) => [
        ...context.getImageData(x * picture.width, y * picture.height, 1, 1).data,
      ]),
    };
  }, places);
  return { ...facts, colors: pixels.map(nameOfColor) };
}

const knownColors: [ColorName, number[]][] = [
  ["red", [220, 38, 38]],
  ["green", [22, 163, 74]],
  ["yellow", [250, 204, 21]],
  ["blue", [37, 99, 235]],
  ["white", [255, 255, 255]],
];

/** A JPEG changes each color a little. */
function nameOfColor(pixel: number[]): ColorName {
  const match = knownColors.find(([, color]) =>
    color.every((channel, index) => Math.abs(channel - pixel[index]!) <= 16),
  );
  return match?.[0] ?? "another";
}

const top = { x: 0.5, y: 0.1 };
const bottom = { x: 0.5, y: 0.9 };
const left = { x: 0.1, y: 0.5 };
const right = { x: 0.9, y: 0.5 };

const pictures = [
  { name: "wide.png", kind: "a wide picture", places: [left, right], colors: ["green", "yellow"] },
  { name: "tall.png", kind: "a tall picture", places: [top, bottom], colors: ["green", "yellow"] },
  {
    name: "turned.jpg",
    kind: "a picture the camera turned",
    places: [top, bottom],
    colors: ["green", "yellow"],
  },
  {
    name: "see-through.png",
    kind: "a see-through picture",
    places: [left, right],
    colors: ["white", "green"],
  },
  {
    name: "moving.gif",
    kind: "the first picture of a GIF",
    places: [left, right],
    colors: ["green", "green"],
  },
];

for (const { name, kind, places, colors } of pictures) {
  test(`AC-07.3 ${kind} becomes a JPEG of 256 by 256 of its middle`, async ({ page }) => {
    await open(page, "none");
    await choose(page, fixturePath(name));
    const made = await readPhoto(page, places);
    expect(made).toMatchObject({ type: "image/jpeg", width: 256, height: 256, colors });
    expect(made.byteCount).toBeLessThanOrEqual(64 * 1024);
  });
}

const refusedFiles = [
  { name: "drawing.svg", kind: "an SVG", reason: "Choose a PNG, JPEG, WebP or GIF file." },
  { name: "text.png", kind: "a text", reason: "Choose a PNG, JPEG, WebP or GIF file." },
  { name: "damaged.png", kind: "a damaged picture", reason: "This picture cannot be read." },
];

for (const { name, kind, reason } of refusedFiles) {
  test(`AC-07.2 ${kind} is refused with the reason`, async ({ page }) => {
    await open(page, "none");
    await choose(page, fixturePath(name));
    await expect(section(page).getByRole("alert")).toContainText(reason);
    await expect(photo(page)).toHaveCount(0);
    await expect(button(page, "Save photo")).toHaveCount(0);
    // Another file is taken after it.
    await choose(page, fixturePath("wide.png"));
    await expect(photo(page)).toHaveAttribute("src", /^blob:/);
    await expect(section(page).getByRole("alert")).toHaveCount(0);
  });
}

test("AC-07.2 a picture of 5 MB is taken, and one byte more is too large", async ({ page }) => {
  // What follows the end of a PNG belongs to no picture.
  const picture = await readFile(fixturePath("wide.png"));
  const pictureOf = (byteCount: number) => ({
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.concat([picture, Buffer.alloc(byteCount - picture.length)]),
  });
  await open(page, "none");
  await choose(page, pictureOf(largestFileBytes + 1));
  await expect(section(page).getByRole("alert")).toHaveText("The photo can be 5 MB at most.");
  await expect(photo(page)).toHaveCount(0);
  await choose(page, pictureOf(largestFileBytes));
  expect((await readPhoto(page, [left, right])).colors).toEqual(["green", "yellow"]);
});

test("AC-07.1 a chosen file shows round before Save, then in the account menu too", async ({
  page,
}) => {
  await open(page, "none");
  await expect(section(page).getByText("S", { exact: true })).toBeVisible();
  await expect(button(page, "Remove photo")).toHaveCount(0);
  await choose(page, fixturePath("wide.png"));
  await expect(photo(page)).toHaveAttribute("src", /^blob:/);
  const isRound = await photo(page).evaluate((image) => {
    const { borderRadius, overflow } = getComputedStyle(image.parentElement!);
    return parseFloat(borderRadius) >= image.clientWidth / 2 && overflow === "hidden";
  });
  expect(isRound).toBe(true);
  await expect(menuPhoto(page)).toHaveCount(0);
  await expect(button(page, "Save photo")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(section(page).getByRole("status")).toHaveText("Your photo is saved.");
  await expect(menuPhoto(page)).toHaveAttribute("src", /^blob:/);
  await expect(button(page, "Change photo")).toBeFocused();

  await pressTab(page);
  await expect(button(page, "Remove photo")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(section(page).getByRole("status")).toHaveText("Your photo is removed.");
  await expect(photo(page)).toHaveCount(0);
  await expect(menuPhoto(page)).toHaveCount(0);
  await expect(button(page, "Upload photo")).toBeFocused();
});

test("AC-07.1 Cancel keeps the photo there was", async ({ page }) => {
  await open(page, "photo");
  await expect(photo(page)).toHaveAttribute("src", /^data:/);
  await choose(page, fixturePath("tall.png"));
  await expect(photo(page)).toHaveAttribute("src", /^blob:/);
  await button(page, "Cancel").click();
  await expect(photo(page)).toHaveAttribute("src", /^data:/);
  await expect(button(page, "Change photo")).toBeFocused();
});

test("AC-07.1 a photo the server refuses stays to be saved again", async ({ page }) => {
  await open(page, "refused");
  await choose(page, fixturePath("wide.png"));
  await button(page, "Save photo").click();
  await expect(section(page).getByRole("alert")).toHaveText("Something went wrong on the server.");
  await expect(photo(page)).toHaveAttribute("src", /^blob:/);
  await expect(button(page, "Save photo")).toBeEnabled();
});

test("AC-07.6 a photo that cannot be loaded leaves the initials", async ({ page }) => {
  await open(page, "not-loaded");
  await expect(photo(page)).toHaveCount(0);
  await expect(menuPhoto(page)).toHaveCount(0);
  await expect(page.locator("[data-account-menu] [aria-hidden=true]")).toHaveText("S");
});

for (const state of ["none", "photo"] as const) {
  test(`AC-07.8 the preview's photo section (${state}) fits a phone, and axe finds nothing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await open(page, state);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the photo section, ${state}`);
    await choose(page, fixturePath("wide.png"));
    await expect(button(page, "Save photo")).toBeVisible();
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the look before Save, ${state}`);
  });
}

test.describe("AC-07.6 the preview has photos and initials", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test("in the people of a diagram, a guest too", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?show=people&still`);
    const avatarOf = (userId: string) => page.locator(`[data-person-avatar="${userId}"]`);
    await expect(avatarOf("sara").locator("img")).toBeVisible();
    await expect(avatarOf("lina").locator("img")).toBeVisible();
    await expect(avatarOf("omar").locator("img")).toHaveCount(0);
    // As large as an avatar was before it could have a photo.
    for (const userId of ["sara", "omar"]) {
      expect(await avatarOf(userId).boundingBox()).toMatchObject({ width: 24, height: 24 });
    }
    // The name stays the button's name.
    await expect(page.getByRole("button", { name: "Sara Example, editing" })).toBeVisible();
  });

  test("in Manage access", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?show=sharing-team`);
    await expect(shareButton(page)).toBeVisible();
    await openManageAccess(page);
    await expect(accessEntry(page, "Bea Member").locator("img")).toBeVisible();
    await expect(accessEntry(page, "Gus Guest").locator("img")).toHaveCount(0);
    await expect(accessEntry(page, "Gus Guest")).toContainText("GG");
  });

  test("in a team's members", async ({ page }) => {
    await page.goto(`${basePath}/design-preview/teams/owner`);
    const members = page.getByRole("region", { name: "Members" }).getByRole("listitem");
    await expect(members).toHaveCount(3);
    await expect(members.locator("img")).toHaveCount(3);
  });

  test("on the Users page", async ({ page }) => {
    await page.goto(`${basePath}/design-preview/users/few`);
    await expect(userRow(page, "Ada Admin").locator("img")).toBeVisible();
    await expect(userRow(page, "Gustav Guest").locator("img")).toHaveCount(0);
    await expect(userRow(page, "Gustav Guest")).toContainText("GG");
  });
});
