/** `12`, `1.2k`, `15k`: the stars as the header shows them, or null up to one star. */
export function starCountText(starCount: number | null): string | null {
  if (starCount === null || starCount <= 1) {
    return null;
  }
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
    .format(starCount)
    .toLowerCase();
}
