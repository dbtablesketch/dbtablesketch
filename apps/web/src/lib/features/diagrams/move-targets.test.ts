// Who is offered to move a diagram, and where to (DM-06.4, rows A4 and A5 of D24).
import { expect, test } from "vitest";

import type { Team, TeamRole } from "#lib/server-api/teams-client.ts";
import { personalPlace, placeOfTeam, sharedPlace } from "#lib/storage/account-place.ts";

import { moveTargetsOf } from "./move-targets.ts";

const shop = placeOfTeam("shop");
const teamsWith = (shopRole: TeamRole): Team[] => [
  { id: "lab", name: "Lab", role: "member" },
  { id: "shop", name: "Shop", role: shopRole },
];
const toLab = { teamId: "lab", name: "Lab" };
const toShop = { teamId: "shop", name: "Shop" };
const toPersonal = { teamId: null, name: "Personal" };

test("DM-06.4 a personal diagram goes to any team its owner is in", () => {
  expect(moveTargetsOf(personalPlace, "admin", teamsWith("member"))).toEqual([toLab, toShop]);
  expect(moveTargetsOf(personalPlace, "admin", [])).toEqual([]);
});

test("DM-06.4 a team's diagram is moved by the team's owners and admins alone", () => {
  for (const role of ["owner", "admin"] as const) {
    expect(moveTargetsOf(shop, "admin", teamsWith(role))).toEqual([toPersonal, toLab]);
  }
  expect(moveTargetsOf(shop, "admin", teamsWith("member"))).toEqual([]);
  // The teams are not read yet, or the person has left this one.
  expect(moveTargetsOf(shop, "admin", [])).toEqual([]);
});

test("DM-06.4 nobody is offered to move a diagram below admin, or one shared with them", () => {
  for (const level of ["view", "comment", "edit"] as const) {
    expect(moveTargetsOf(personalPlace, level, teamsWith("owner"))).toEqual([]);
    expect(moveTargetsOf(shop, level, teamsWith("owner"))).toEqual([]);
  }
  expect(moveTargetsOf(sharedPlace, "admin", teamsWith("owner"))).toEqual([]);
});
