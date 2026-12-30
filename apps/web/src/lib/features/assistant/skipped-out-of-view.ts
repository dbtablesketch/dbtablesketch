// What is out of view in a long chat is on the page, for the keyboard, a screen reader and the browser's own
// search, but the browser neither lays it out nor draws it. Its height is a guess until it was in view
// once, so this is only for browsers that keep the place of what is read when something above it changes.

/** The classes of a part that can be skipped. What stands out of it a little, as a focus ring, still shows. */
export const skippedOutOfView =
  "supports-[overflow-anchor:auto]:[content-visibility:auto] [overflow-clip-margin:4px]";

/** About the pixels of height that a text of one character has in the panel. */
const pixelsForCharacter = 0.5;

/** The height of a part with so many characters until it was in view, for `contain-intrinsic-block-size`. */
export function likelyHeight(characterCount: number): string {
  return `auto ${Math.round(20 + characterCount * pixelsForCharacter)}px`;
}
