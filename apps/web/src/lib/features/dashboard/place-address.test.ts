// The dashboard's place in its address and back (DM-06.1).
import { expect, test } from "vitest";

import { personalPlace, placeOfTeam, sharedPlace } from "#lib/storage/account-place.ts";

import {
  addressOfFolder,
  addressOfPlace,
  addressToCorrect,
  folderOfAddress,
  placeOfAddress,
} from "./place-address.ts";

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

const shop = placeOfTeam("shop");
const blog = placeOfTeam("blog");
const shopAddress = addressOfPlace(shop, home);

test("DM-06.1 the address says which place is shown when it asked for another one", () => {
  // `/` opened the place used last.
  expect(addressToCorrect(home, home, shop)?.href).toBe("https://sketch.example/?team=shop");
  // The team is gone, so Personal shows.
  expect(addressToCorrect(shopAddress, shopAddress, personalPlace)?.href).toBe(home.href);
  // What the arrival took off the address meanwhile stays off.
  const newDiagramAddress = new URL("https://sketch.example/?new");
  expect(addressToCorrect(newDiagramAddress, home, shop)?.href).toBe(shopAddress.href);
});

test("DM-06.1 an address that names the place shown stays as it is written", () => {
  const favorites = new URL("https://sketch.example/?team=shop&view=favorites");
  expect(addressToCorrect(favorites, favorites, shop)).toBeNull();
  expect(addressToCorrect(home, home, personalPlace)).toBeNull();
});

test("DM-06.1 another history entry reached before the list is read keeps its own address", () => {
  const blogAddress = addressOfPlace(blog, home);
  expect(addressToCorrect(blogAddress, home, blog)).toBeNull();
  expect(addressToCorrect(blogAddress, shopAddress, personalPlace)).toBeNull();
  const diagramAddress = new URL("https://sketch.example/d/orders");
  expect(addressToCorrect(home, diagramAddress, shop)).toBeNull();
});

test("DM-02.4 an open folder is in the address beside its place, and another place drops it", () => {
  const inShop = addressOfFolder("drafts", shopAddress);
  expect(inShop.href).toBe("https://sketch.example/?team=shop&folder=drafts");
  expect(folderOfAddress(inShop)).toBe("drafts");
  expect(placeOfAddress(inShop)).toEqual(shop);
  expect(addressOfFolder(null, inShop).href).toBe(shopAddress.href);
  expect(addressOfPlace(blog, inShop).href).toBe("https://sketch.example/?team=blog");

  // Without a team it is a folder of one's own, whichever place was used last.
  const inPersonal = addressOfFolder("notes", home);
  expect(inPersonal.href).toBe("https://sketch.example/?folder=notes");
  expect(placeOfAddress(inPersonal)).toEqual(personalPlace);
  expect(folderOfAddress(new URL("https://sketch.example/?folder="))).toBeNull();
});

test("DM-02.4 a folder that is gone goes off the address, one that is there stays", () => {
  const inShop = addressOfFolder("drafts", shopAddress);
  expect(addressToCorrect(inShop, inShop, shop, { isFolderGone: true })?.href).toBe(
    shopAddress.href,
  );
  expect(addressToCorrect(inShop, inShop, shop, { isFolderGone: false })).toBeNull();
  expect(addressToCorrect(inShop, shopAddress, shop, { isFolderGone: true })).toBeNull();
  // The team is gone too.
  expect(addressToCorrect(inShop, inShop, personalPlace, { isFolderGone: true })?.href).toBe(
    home.href,
  );
});
