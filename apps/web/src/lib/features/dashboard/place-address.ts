// The dashboard's place in its address (DM-06.1): `/?team=<team id>`, `/?shared=true`, and no
// parameter for Personal.
import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";

const teamParameter = "team";
const sharedParameter = "shared";

/** The place an address names, or null when it names none. */
export function placeOfAddress(address: URL): AccountPlace | null {
  const teamId = address.searchParams.get(teamParameter);
  if (teamId) {
    return placeOfTeam(teamId);
  }
  return address.searchParams.get(sharedParameter) === "true" ? sharedPlace : null;
}

/** The same address with the place in it; other parameters and the hash stay. */
export function addressOfPlace(place: AccountPlace, address: URL): URL {
  const placeAddress = new URL(address);
  placeAddress.searchParams.delete(teamParameter);
  placeAddress.searchParams.delete(sharedParameter);
  if (place.kind === "team") {
    placeAddress.searchParams.set(teamParameter, place.teamId);
  } else if (place.kind === "shared") {
    placeAddress.searchParams.set(sharedParameter, "true");
  }
  return placeAddress;
}

/**
 * The address to put in place of the current one once a place is shown, or null when it stays: it
 * names that place already, or it is another history entry than the one that asked for the place,
 * which Back and Forward reach before the place's list is read.
 */
export function addressToCorrect(asked: URL, current: URL, shown: AccountPlace): URL | null {
  const askedPlace = placeOfAddress(asked) ?? personalPlace;
  const currentPlace = placeOfAddress(current) ?? personalPlace;
  const isSameEntry = asked.pathname === current.pathname && isSamePlace(askedPlace, currentPlace);
  return isSameEntry && !isSamePlace(currentPlace, shown) ? addressOfPlace(shown, current) : null;
}
