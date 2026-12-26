// The dashboard's place in its address and back (DM-06.1).
import { expect, test } from "vitest";

import { personalPlace, placeOfTeam, sharedPlace } from "#lib/storage/account-place.ts";

import { addressOfPlace, placeOfAddress } from "./place-address.ts";

const home = new URL("https://sketch.example/");

test("DM-06.1 a team and Shared with me have addresses of their own, and Personal has none", () => {
  const teamAddress = addressOfPlace(placeOfTeam("shop"), home);
  expect(teamAddress.href).toBe("https://sketch.example/?team=shop");
  expect(placeOfAddress(teamAddress)).toEqual(placeOfTeam("shop"));

  const sharedAddress = addressOfPlace(sharedPlace, teamAddress);
  expect(sharedAddress.href).toBe("https://sketch.example/?shared=true");
  expect(placeOfAddress(sharedAddress)).toEqual(sharedPlace);

  expect(addressOfPlace(personalPlace, sharedAddress).href).toBe(home.href);
  expect(placeOfAddress(home)).toBeNull();
  expect(placeOfAddress(new URL("https://sketch.example/?team=&shared=no"))).toBeNull();
});

test("DM-06.1 the other parameters and the hash stay, and the given address is not changed", () => {
  const address = new URL("https://sketch.example/?view=favorites&team=blog#top");
  expect(addressOfPlace(placeOfTeam("shop"), address).href).toBe(
    "https://sketch.example/?view=favorites&team=shop#top",
  );
  expect(address.searchParams.get("team")).toBe("blog");
});
