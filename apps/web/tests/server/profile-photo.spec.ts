// One's own photo on /settings/account of the server build against the real binary (AC-07.1 to AC-07.3),
// and the admin who removes somebody's (AC-07.7). How each kind of picture becomes the small photo is in
// tests/e2e/profile-photo-preview.spec.ts.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { auditEvents } from "../e2e/audit-log-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { expectNoSidewaysScrolling } from "../e2e/team-groups-pages";
import { askByKeyboard, changeUserByKeyboard, userMenuButton, userRow } from "../e2e/users-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { pageInAnotherBrowser } from "./diagram-steps";
import { startNetworkBetween } from "./network-between";
import {
  accountMenuButton,
  accountMenuInitials,
  choosePhoto,
  expectPhoto,
  fixturePath,
  photoButton,
  photoSection,
  pictureWithPlace,
  placeTraces,
  setPhotoThroughApi,
} from "./profile-photo-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";

/** The id of the photo the page's person has, null without one. */
async function storedAvatarId(page: Page): Promise<string | null> {
  const answer = await page.request.get("/api/auth/session");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { user: { avatar_id: string | null } }).user.avatar_id;
}

async function openAccountPage(page: Page): Promise<void> {
  await page.goto("/settings/account");
  await expect(photoSection(page)).toBeVisible();
}

/** Every request the page sends to change something, from now on. */
function recordChanges(page: Page): string[] {
  const changes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") {
      changes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    }
  });
  return changes;
}

test("AC-07.1 a photo is uploaded, changed and removed by keyboard, and the account menu follows", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openAccountPage(page);
  await expect(photoSection(page)).toContainText("AA");
  await expect(photoButton(page, "Remove photo")).toHaveCount(0);

  await choosePhoto(page, "Upload photo", fixturePath("wide.png"));
  await expect(photoSection(page).locator("img")).toHaveAttribute("src", /^blob:/);
  await expect(accountMenuButton(page).locator("img")).toHaveCount(0);
  expect(await storedAvatarId(page)).toBeNull();
  await expect(photoButton(page, "Save photo")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(photoSection(page).getByRole("status")).toHaveText("Your photo is saved.");
  const firstId = (await storedAvatarId(page))!;
  await expectPhoto(photoSection(page), firstId);
  await expectPhoto(accountMenuButton(page), firstId);

  await choosePhoto(page, "Change photo", fixturePath("tall.png"));
  await expect(photoButton(page, "Save photo")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(photoSection(page).getByRole("status")).toHaveText("Your photo is saved.");
  const secondId = (await storedAvatarId(page))!;
  expect(secondId).not.toBe(firstId);
  await expectPhoto(accountMenuButton(page), secondId);
  expect((await page.request.get(`/api/avatars/${firstId}`)).status()).toBe(404);

  // Another page, which asks the server who is signed in, and the name saved without the photo.
  await page.goto("/");
  await expectPhoto(accountMenuButton(page), secondId);
  await openAccountPage(page);
  await page.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("profile-saved")).toBeVisible();
  await expectPhoto(photoSection(page), secondId);

  await photoButton(page, "Change photo").focus();
  await page.keyboard.press("Tab");
  await expect(photoButton(page, "Remove photo")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(photoSection(page).getByRole("status")).toHaveText("Your photo is removed.");
  await expect(photoSection(page).locator("img")).toHaveCount(0);
  await expect(accountMenuButton(page).locator("img")).toHaveCount(0);
  await expect(accountMenuInitials(page)).toHaveText("AL");
  await expect(photoButton(page, "Upload photo")).toBeFocused();
  expect(await storedAvatarId(page)).toBeNull();
});

test("AC-07.2 a file that is refused is never sent", async ({ page, request }) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openAccountPage(page);
  const changes = recordChanges(page);
  const picture = await readFile(fixturePath("wide.png"));
  const tooLarge = {
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.concat([picture, Buffer.alloc(5 * 1024 * 1024 + 1 - picture.length)]),
  };
  for (const [file, reason] of [
    [tooLarge, "The photo can be 5 MB at most."],
    [fixturePath("drawing.svg"), "Choose a PNG, JPEG, WebP or GIF file."],
    [fixturePath("damaged.png"), "This picture cannot be read."],
  ] as const) {
    await choosePhoto(page, "Upload photo", file);
    await expect(photoSection(page).getByRole("alert")).toContainText(reason);
    await expect(photoButton(page, "Save photo")).toHaveCount(0);
  }
  expect(changes).toEqual([]);
  expect(await storedAvatarId(page)).toBeNull();
});

/** The body of the only request that sets a photo, out of all that the browser sent. */
function sentPhoto(sentBytes: Buffer[]): Buffer {
  const requestLine = "PUT /api/account/avatar HTTP/1.1\r\n";
  const connections = sentBytes.filter((bytes) => bytes.includes(requestLine));
  expect(connections).toHaveLength(1);
  const [bytes] = connections as [Buffer];
  const start = bytes.indexOf(requestLine);
  expect(bytes.indexOf(requestLine, start + 1)).toBe(-1);
  const bodyStart = bytes.indexOf("\r\n\r\n", start) + 4;
  const headers = bytes.subarray(start, bodyStart).toString("latin1");
  expect(headers).toMatch(/^content-type: image\/jpeg\r$/im);
  const length = Number(/^content-length: (\d+)\r$/im.exec(headers)?.[1]);
  return bytes.subarray(bodyStart, bodyStart + length);
}

/** Every file below the folder. */
async function filesBelow(folder: string): Promise<Buffer[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => readFile(join(entry.parentPath, entry.name))),
  );
}

test("AC-07.3 only a small JPEG is sent, without the original, its name and the place it was taken", async ({
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  const picture = await pictureWithPlace();
  const fileName = "our-garden-at-home.jpg";
  const traces = [...placeTraces, Buffer.from(fileName)];
  for (const trace of placeTraces) {
    expect(picture.includes(trace)).toBe(true);
  }

  const network = await startNetworkBetween(server.origin);
  try {
    const page = await pageInAnotherBrowser(browser, network.origin);
    await openAccountPage(page);
    await choosePhoto(page, "Upload photo", {
      name: fileName,
      mimeType: "image/jpeg",
      buffer: picture,
    });
    await photoButton(page, "Save photo").press("Enter");
    await expect(photoSection(page).getByRole("status")).toHaveText("Your photo is saved.");
    const avatarId = (await storedAvatarId(page))!;
    await expectPhoto(photoSection(page), avatarId);

    const sentBytes = network.sentBytes();
    const photo = sentPhoto(sentBytes);
    expect(photo.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(photo.length).toBeLessThanOrEqual(64 * 1024);
    const stored = await page.request.get(`/api/avatars/${avatarId}`);
    expect(stored.headers()["content-type"]).toBe("image/jpeg");
    expect((await stored.body()).equals(photo)).toBe(true);

    const keptBytes = [
      ...(await filesBelow(server.dataFolder)),
      Buffer.from(server.outputLines.join("\n")),
    ];
    // The search finds what is there.
    expect(keptBytes.some((bytes) => bytes.includes(avatarId))).toBe(true);
    for (const trace of traces) {
      expect(sentBytes.some((bytes) => bytes.includes(trace))).toBe(false);
      expect(keptBytes.some((bytes) => bytes.includes(trace))).toBe(false);
    }
    expect(await placesKeeping(page, fileName)).toEqual([]);
    await page.context().close();
  } finally {
    await network.close();
  }
});

test("AC-07.1 what the server refuses is said, and the photo can be saved again", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openAccountPage(page);
  await choosePhoto(page, "Upload photo", fixturePath("wide.png"));
  const refuse = (status: number, error: Record<string, unknown>) =>
    page.route("**/api/account/avatar", (route) => route.fulfill({ status, json: { error } }), {
      times: 1,
    });
  const problem = photoSection(page).getByRole("alert");
  const tooOften = "You changed your photo too often. Try again later.";
  await refuse(429, { code: "too_many_avatar_changes", message: tooOften });
  await photoButton(page, "Save photo").click();
  await expect(problem).toHaveText(tooOften);

  const wrongImage = "Send a JPEG image of 256 by 256 pixels.";
  await refuse(422, {
    code: "invalid_fields",
    message: "Some fields need another value.",
    fields: { image: { code: "avatar_invalid", message: wrongImage } },
  });
  await photoButton(page, "Save photo").click();
  await expect(problem).toHaveText(wrongImage);
  await expect(photoSection(page).locator("img")).toHaveAttribute("src", /^blob:/);

  // The session ended meanwhile.
  await page.request.post("/api/auth/sign-out");
  await photoButton(page, "Save photo").click();
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fsettings%2Faccount`);
});

test("AC-07.8 the account page with a photo fits a phone, and axe finds nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  const avatarId = await setPhotoThroughApi(page, page.request, "#166534");
  await page.setViewportSize({ width: 360, height: 700 });
  await openAccountPage(page);
  // The button's name stays with a photo in it.
  await expectPhoto(accountMenuButton(page), avatarId);
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "/settings/account with a photo");
  await choosePhoto(page, "Change photo", fixturePath("wide.png"));
  await expect(photoButton(page, "Save photo")).toBeVisible();
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "the look before Save");
});

test("AC-07.7 an admin removes somebody's photo after a question, and the audit log says so", async ({
  page,
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const memberPage = await openVisitorPage(browser, server.origin);
  await signUpMemberInPage(memberPage);
  const avatarId = await setPhotoThroughApi(memberPage, memberPage.request, "#be185d");
  await signInPage(page, admin);
  await setPhotoThroughApi(page, page.request, "#166534");

  await page.goto("/settings/users");
  const row = userRow(page, member.name);
  await expectPhoto(row, avatarId);
  // One's own is removed on the account page.
  await userMenuButton(page, admin.name).press("Enter");
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await page.keyboard.press("Escape");

  await askByKeyboard(page, member.name, "Remove photo");
  await expectNoAxeViolationsInBothThemes(page, "the question before removing a photo");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectPhoto(row, avatarId);
  await changeUserByKeyboard(page, member.name, "Remove photo");
  await expect(row.locator("img")).toHaveCount(0);
  await expect(row).toContainText("BM");
  await expect(userMenuButton(page, member.name)).toBeFocused();

  expect((await memberPage.request.get(`/api/avatars/${avatarId}`)).status()).toBe(404);
  await openAccountPage(memberPage);
  await expect(photoButton(memberPage, "Upload photo")).toBeVisible();
  await expect(accountMenuInitials(memberPage)).toHaveText("BM");
  await page.goto("/settings/audit");
  await expect(auditEvents(page).first()).toContainText(
    `${admin.name} removed the photo of ${member.name}`,
  );
  await memberPage.context().close();
});
