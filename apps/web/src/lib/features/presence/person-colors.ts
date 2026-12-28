// The colors of the people who have a diagram open (RT-02.9): `--person-1` to `--person-8` in
// `packages/ui/src/theme.css`, each with the color of the text on it.

export const personColorCount = 8;

/** The color of the person at `place` in the order of joining, from 0: the ninth has the first again. */
export function personColorNumber(place: number): number {
  return (place % personColorCount) + 1;
}

export function personColor(colorNumber: number): string {
  return `var(--person-${colorNumber})`;
}

/** A surface in the person's color with readable text on it, as a style. */
export function personSurfaceStyle(colorNumber: number): string {
  return `background-color: ${personColor(colorNumber)}; color: var(--person-${colorNumber}-text);`;
}
