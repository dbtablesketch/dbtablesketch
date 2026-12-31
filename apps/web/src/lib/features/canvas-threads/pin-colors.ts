// The color of a pin (D8 of the canvas-threads plan): the one its person has while they are here
// (RT-02.9), so a pin and a pointer of the same person look alike, and otherwise one worked out from
// their id, the same for everybody and on every visit.
import { personColorCount, personColorNumber } from "#lib/features/presence/person-colors.ts";

/** `userId` is null for a deleted account, which has the first color. */
export function pinColorNumber(
  userId: string | null,
  colorsHere: ReadonlyMap<string, number>,
): number {
  if (userId === null) {
    return personColorNumber(0);
  }
  return colorsHere.get(userId) ?? personColorNumber(placeOf(userId));
}

/** Every character counts by its place, since ids made at about the same time begin alike. */
function placeOf(userId: string): number {
  let place = 0;
  for (const character of userId) {
    place = (place * 31 + character.charCodeAt(0)) % (personColorCount * 1_000_003);
  }
  return place;
}
