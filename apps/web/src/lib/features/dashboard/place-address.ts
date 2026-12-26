// The dashboard's place in its address (DM-06.1): `/?team=<team id>`, `/?shared=true`, and no
// parameter for Personal.
import { placeOfTeam, sharedPlace, type AccountPlace } from "#lib/storage/account-place.ts";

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
