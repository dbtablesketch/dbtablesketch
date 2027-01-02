// The dashboard's place in its address (DM-06.1): `/?team=<team id>`, `/?shared=true`, and no
// parameter for Personal. An open folder of the place is `folder=<folder id>` beside it (DM-02.4), also
// in Personal, which such an address names.
import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";

const teamParameter = "team";
const sharedParameter = "shared";
export const folderParameter = "folder";

/** The place an address names, or null when it names none. */
export function placeOfAddress(address: URL): AccountPlace | null {
  const teamId = address.searchParams.get(teamParameter);
  if (teamId) {
    return placeOfTeam(teamId);
  }
  if (address.searchParams.get(sharedParameter) === "true") {
    return sharedPlace;
  }
  return folderOfAddress(address) === null ? null : personalPlace;
}

/** The id of the folder an address names, or null when it names none. */
export function folderOfAddress(address: URL): string | null {
  return address.searchParams.get(folderParameter) || null;
}

/** The same address with the folder in it, or with none for null. */
export function addressOfFolder(folderId: string | null, address: URL): URL {
  const folderAddress = new URL(address);
  folderAddress.searchParams.delete(folderParameter);
  if (folderId !== null) {
    folderAddress.searchParams.set(folderParameter, folderId);
  }
  return folderAddress;
}

/** The same address with the place in it and no folder; other parameters and the hash stay. */
export function addressOfPlace(place: AccountPlace, address: URL): URL {
  const placeAddress = addressOfFolder(null, address);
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
 * which Back and Forward reach before the place's list is read. A folder that is gone goes off the
 * address, and its place shows.
 */
export function addressToCorrect(
  asked: URL,
  current: URL,
  shown: AccountPlace,
  { isFolderGone }: { isFolderGone: boolean } = { isFolderGone: false },
): URL | null {
  const askedPlace = placeOfAddress(asked) ?? personalPlace;
  const currentPlace = placeOfAddress(current) ?? personalPlace;
  const isSameEntry =
    asked.pathname === current.pathname &&
    isSamePlace(askedPlace, currentPlace) &&
    folderOfAddress(asked) === folderOfAddress(current);
  if (!isSameEntry) {
    return null;
  }
  if (!isSamePlace(currentPlace, shown)) {
    return addressOfPlace(shown, current);
  }
  return isFolderGone && folderOfAddress(current) !== null ? addressOfFolder(null, current) : null;
}
