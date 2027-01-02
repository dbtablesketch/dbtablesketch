// How large the image of a public diagram is drawn (SH-04.2).

/** The image export's Standard scale (EX-07.1). */
const standardScale = 1.25;

/** The Standard scale, or less when the longer side would pass the limit. */
export function shareImageScale(
  size: { width: number; height: number },
  longestSide: number,
): number {
  const scale = Math.min(standardScale, longestSide / Math.max(size.width, size.height));
  // Rounded down, so the image's rounded-up pixel size never passes the limit.
  return Math.floor(scale * 100_000) / 100_000;
}

/** The longer side's limit in pixels (SH-04.2), then smaller ones for an image over 5 MiB. */
const longestSides: readonly number[] = [4096, 2896, 2048];

/** An image that was small enough, and what it was drawn from. */
export type FittingImage = {
  fullSize: { width: number; height: number };
  objectCount: number;
  longestSide: number;
};

/**
 * The limits to try in turn. A larger one that was too much for the last image is left out while the
 * diagram has the same size and no fewer objects, so a large diagram is not drawn whole twice after
 * each change.
 */
export function longestSidesFor(
  { fullSize, objectCount }: Pick<FittingImage, "fullSize" | "objectCount">,
  lastImage: FittingImage | null,
): readonly number[] {
  const isLikeTheLast =
    lastImage !== null &&
    fullSize.width === lastImage.fullSize.width &&
    fullSize.height === lastImage.fullSize.height &&
    objectCount >= lastImage.objectCount;
  return isLikeTheLast
    ? longestSides.filter((longestSide) => longestSide <= lastImage.longestSide)
    : longestSides;
}
