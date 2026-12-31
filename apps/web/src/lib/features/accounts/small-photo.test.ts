// What is refused before a picture is decoded. The pictures themselves need a browser:
// tests/e2e/profile-photo-preview.spec.ts.
import { describe, expect, test } from "vitest";

import { isPictureBeginning, largestFileBytes, makeSmallPhoto } from "./small-photo.ts";

const bytesOf = (text: string) => Uint8Array.from(text, (sign) => sign.charCodeAt(0));

describe("the first bytes of a file", () => {
  test.each([
    ["PNG", "\x89PNG\r\n\x1a\n\0\0\0\r"],
    ["JPEG", "\xff\xd8\xff\xe1\0\0Exif\0\0"],
    ["GIF", "GIF89a\x01\0\x01\0\0\0"],
    ["old GIF", "GIF87a\x01\0\x01\0\0\0"],
    ["WebP", "RIFF\x24\0\0\0WEBP"],
  ])("AC-07.2 a %s is a picture", (_format, beginning) => {
    expect(isPictureBeginning(bytesOf(beginning))).toBe(true);
  });

  test.each([
    ["an SVG", '<svg xmlns="'],
    ["a text", "Hello there."],
    ["a sound in the same container as WebP", "RIFF\x24\0\0\0WAVE"],
    ["an empty file", ""],
  ])("AC-07.2 %s is none", (_kind, beginning) => {
    expect(isPictureBeginning(bytesOf(beginning))).toBe(false);
  });
});

describe("a file that is refused", () => {
  test("AC-07.2 one byte over 5 MB is too large, before it is looked into", async () => {
    const file = new File([new Uint8Array(largestFileBytes + 1)], "photo.png");
    expect(await makeSmallPhoto(file)).toEqual({ problem: "too-large" });
  });

  test("AC-07.2 5 MB are not too large, but have to be a picture", async () => {
    const file = new File([new Uint8Array(largestFileBytes)], "photo.png", { type: "image/png" });
    expect(await makeSmallPhoto(file)).toEqual({ problem: "no-picture" });
  });

  test("AC-07.2 an SVG is no picture here", async () => {
    const file = new File(["<svg/>"], "photo.svg", { type: "image/svg+xml" });
    expect(await makeSmallPhoto(file)).toEqual({ problem: "no-picture" });
  });
});
