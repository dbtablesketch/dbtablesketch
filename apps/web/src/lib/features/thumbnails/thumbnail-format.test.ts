// WebP where the browser writes it, else PNG (DM-01.6).
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** A canvas of a browser that writes the given types, and PNG for every other, as they all do. */
function stubCanvas(writtenTypes: string[]) {
  const convertToBlob = vi.fn(
    async ({ type }: { type: string }) =>
      new Blob(["image"], { type: writtenTypes.includes(type) ? type : "image/png" }),
  );
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({});
      convertToBlob = convertToBlob;
    },
  );
  return convertToBlob;
}

// What the browser writes is found out once, so each test loads the module anew.
beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

test("DM-01.6 a browser that writes WebP sends WebP, and is asked once", async () => {
  const convertToBlob = stubCanvas(["image/webp"]);
  const { thumbnailFormatOfBrowser } = await import("./thumbnail-format.ts");
  expect(await thumbnailFormatOfBrowser()).toMatchObject({
    mediaType: "image/webp",
    qualities: [0.82, 0.6],
    sizes: [1],
  });
  await thumbnailFormatOfBrowser();
  expect(convertToBlob).toHaveBeenCalledTimes(1);
});

test("DM-01.6 one that writes PNG instead, as Safari, sends PNG, smaller until it fits", async () => {
  stubCanvas([]);
  const { thumbnailFormatOfBrowser } = await import("./thumbnail-format.ts");
  const { mediaType, qualities, sizes } = await thumbnailFormatOfBrowser();
  expect(mediaType).toBe("image/png");
  expect(qualities).toEqual([undefined]);
  expect([...sizes].sort((first, second) => second - first)).toEqual(sizes);
  // The last size fits whatever is drawn.
  const smallest = sizes.at(-1)!;
  expect(640 * smallest * 400 * smallest * 4).toBeLessThan(256 * 1024);
});
