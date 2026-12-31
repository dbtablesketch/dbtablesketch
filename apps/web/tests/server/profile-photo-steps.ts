// Steps of a person's photo (AC-07) on the server build: the account page's section, a photo set through
// the API, and a picture that says where it was taken.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const fixturePath = (name: string): string =>
  fileURLToPath(new URL(`../e2e/profile-photo-fixtures/${name}`, import.meta.url));

export const photoSection = (page: Page): Locator =>
  page.getByRole("region", { name: "Photo", exact: true });
export const photoButton = (page: Page, name: string): Locator =>
  photoSection(page).getByRole("button", { name, exact: true });
export const accountMenuButton = (page: Page): Locator =>
  page.getByRole("banner").getByRole("button", { name: "Your account", exact: true });

/** What shows in the account menu's button, beside the name that a screen reader hears. */
export const accountMenuInitials = (page: Page): Locator =>
  accountMenuButton(page).locator("[aria-hidden=true]");

export type ChosenFile = string | { name: string; mimeType: string; buffer: Buffer };

/** Opens the file chooser with the button and Enter, and chooses the file. */
export async function choosePhoto(
  page: Page,
  buttonName: "Upload photo" | "Change photo",
  file: ChosenFile,
): Promise<void> {
  const chooserOpened = page.waitForEvent("filechooser");
  await photoButton(page, buttonName).press("Enter");
  await (await chooserOpened).setFiles(file);
}

/** The place shows this photo of the server, and the browser could read it. */
export async function expectPhoto(place: Locator, avatarId: string): Promise<void> {
  const image = place.locator("img");
  await expect(image).toHaveAttribute("src", `/api/avatars/${avatarId}`);
  await expect
    .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBe(256);
}

/** Sets the photo of whom `request` is signed in as, and answers its id. `page` only draws it. */
export async function setPhotoThroughApi(
  page: Page,
  request: APIRequestContext,
  color: string,
): Promise<string> {
  const drawn = await page.evaluate(async (fillColor) => {
    const canvas = new OffscreenCanvas(256, 256);
    const context = canvas.getContext("2d")!;
    context.fillStyle = fillColor;
    context.fillRect(0, 0, 256, 256);
    const photo = await canvas.convertToBlob({ type: "image/jpeg" });
    return [...new Uint8Array(await photo.arrayBuffer())];
  }, color);
  const stored = await request.put("/api/account/avatar", {
    data: Buffer.from(drawn),
    headers: { "Content-Type": "image/jpeg" },
  });
  expect(stored.status()).toBe(200);
  return ((await stored.json()) as { avatar_id: string }).avatar_id;
}

export async function removePhotoThroughApi(request: APIRequestContext): Promise<void> {
  expect((await request.delete("/api/account/avatar")).status()).toBe(204);
}

/** What the picture of `pictureWithPlace` says of itself. */
export const placeDescription = "Taken in the garden behind the house";

/** The degrees, minutes and seconds of a coordinate, as Exif writes them. */
function coordinateBytes(numbers: [number, number, number]): Buffer {
  const bytes = Buffer.alloc(24);
  numbers.forEach((number, index) => {
    bytes.writeUInt32BE(number, index * 8);
    bytes.writeUInt32BE(1, index * 8 + 4);
  });
  return bytes;
}

const latitude = coordinateBytes([23, 48, 37]);
const longitude = coordinateBytes([90, 24, 45]);

/** What of the place may be nowhere but in the file: the description, the block's name, the coordinates. */
export const placeTraces: Buffer[] = [
  Buffer.from(placeDescription),
  Buffer.from("Exif\0\0"),
  latitude,
  longitude,
];

type ExifEntry = { tag: number; type: number; count: number; value: Buffer };

/** A directory of an Exif block at this offset, with the values that do not fit in it behind it. */
function exifDirectory(entries: ExifEntry[], offset: number): Buffer {
  const directory = Buffer.alloc(2 + entries.length * 12 + 4);
  directory.writeUInt16BE(entries.length, 0);
  const values: Buffer[] = [];
  let valueOffset = offset + directory.length;
  entries.forEach(({ tag, type, count, value }, index) => {
    const start = 2 + index * 12;
    directory.writeUInt16BE(tag, start);
    directory.writeUInt16BE(type, start + 2);
    directory.writeUInt32BE(count, start + 4);
    if (value.length <= 4) {
      value.copy(directory, start + 8);
    } else {
      directory.writeUInt32BE(valueOffset, start + 8);
      values.push(value);
      valueOffset += value.length;
    }
  });
  return Buffer.concat([directory, ...values]);
}

const asciiType = 2;
const longType = 4;
const rationalType = 5;

/** An Exif block (APP1) with the description and the place where the picture was taken. */
function exifWithPlace(): Buffer {
  const header = Buffer.from("MM\0*\0\0\0\b", "latin1");
  // An even length, since the directories begin at even offsets.
  const description = Buffer.from(placeDescription.padEnd(placeDescription.length + 2, "\0"));
  const evenDescription = description.subarray(0, description.length - (description.length % 2));
  const imageDirectory = (placeOffset: number) => {
    const offsetBytes = Buffer.alloc(4);
    offsetBytes.writeUInt32BE(placeOffset);
    return exifDirectory(
      [
        { tag: 0x010e, type: asciiType, count: evenDescription.length, value: evenDescription },
        { tag: 0x8825, type: longType, count: 1, value: offsetBytes },
      ],
      header.length,
    );
  };
  const placeOffset = header.length + imageDirectory(0).length;
  const placeDirectory = exifDirectory(
    [
      { tag: 1, type: asciiType, count: 2, value: Buffer.from("N\0") },
      { tag: 2, type: rationalType, count: 3, value: latitude },
      { tag: 3, type: asciiType, count: 2, value: Buffer.from("E\0") },
      { tag: 4, type: rationalType, count: 3, value: longitude },
    ],
    placeOffset,
  );
  const content = Buffer.concat([
    Buffer.from("Exif\0\0"),
    header,
    imageDirectory(placeOffset),
    placeDirectory,
  ]);
  const segmentStart = Buffer.from([0xff, 0xe1, 0, 0]);
  segmentStart.writeUInt16BE(content.length + 2, 2);
  return Buffer.concat([segmentStart, content]);
}

/** A JPEG as a phone makes one, with the place in it, in place of the Exif block the fixture has. */
export async function pictureWithPlace(): Promise<Buffer> {
  const picture = await readFile(fixturePath("turned.jpg"));
  const blockStart = picture.indexOf(Buffer.from("Exif\0\0")) - 4;
  expect(picture.readUInt16BE(blockStart)).toBe(0xffe1);
  const blockEnd = blockStart + 2 + picture.readUInt16BE(blockStart + 2);
  return Buffer.concat([
    picture.subarray(0, blockStart),
    exifWithPlace(),
    picture.subarray(blockEnd),
  ]);
}
