import { describe, expect, test } from "vitest";

import {
  badgeHeight,
  badgesInView,
  badgeText,
  badgeWidthOf,
  boxOfBadge,
  findingBadgeOffset,
  groupNameBox,
  peopleNamesBox,
  placeBadges,
  type BadgeBox,
  type DiscussedBox,
} from "./badge-places.ts";

function discussedBox(changes: Partial<DiscussedBox> = {}): DiscussedBox {
  return {
    objectId: "users",
    kind: "table",
    name: "users",
    openCount: 3,
    unreadCount: 0,
    findingCount: 0,
    isTopTaken: false,
    isDimmed: false,
    x: 0,
    y: 0,
    width: 240,
    height: 200,
    ...changes,
  };
}

function placeOne(box: DiscussedBox, obstacles: BadgeBox[] = [], zoom = 1): BadgeBox {
  const others = obstacles.map((obstacle, index) => ({ ...obstacle, objectId: `other-${index}` }));
  const badges = placeBadges([box], [{ ...box }, ...others], zoom);
  expect(badges).toHaveLength(1);
  return boxOfBadge(badges[0]!);
}

const areMeeting = (first: BadgeBox, second: BadgeBox) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

describe("DS-03.3 a discussion badge covers nothing of its object or another", () => {
  test("it stands above the top right corner, clear of the marks at the corner", () => {
    for (const zoom of [0.25, 0.5, 1, 2]) {
      const badge = placeOne(discussedBox(), [], zoom);
      expect(badge.y + badge.height).toBeLessThan(0);
      expect(badge.x).toBeGreaterThan(0);
      expect(badge.x + badge.width).toBeLessThanOrEqual(240 - 10);
    }
  });

  test("with a table right above, it goes beside the corner, above the first connection dot", () => {
    const tableAbove = { x: 0, y: -100, width: 240, height: 100 };
    for (const zoom of [0.5, 1]) {
      const badge = placeOne(discussedBox(), [tableAbove], zoom);
      expect(badge.x).toBeGreaterThan(240 + 10);
      expect(badge.y + badge.height).toBeLessThan(34 + 13 - 5 / zoom);
      expect(areMeeting(badge, tableAbove)).toBe(false);
    }
  });

  test("with tables above and beside, it goes below", () => {
    const neighbors = [
      { x: 0, y: -100, width: 240, height: 100 },
      { x: 240, y: 0, width: 240, height: 200 },
    ];
    const badge = placeOne(discussedBox(), neighbors);
    expect(badge.y).toBeGreaterThan(200);
    expect(neighbors.some((neighbor) => areMeeting(badge, neighbor))).toBe(false);
  });

  test("it leaves the place above to the tools that are there", () => {
    const badge = placeOne(discussedBox({ isTopTaken: true }));
    expect(badge.x).toBeGreaterThan(240);
  });

  test("it covers no name of the people who have its object selected, at any zoom", () => {
    const people = ["Sara Example", "Omar Sample"].map((name, index) => ({
      userId: name,
      name,
      colorNumber: index,
      access: "edit" as const,
      isGuest: false,
      initials: name[0]!,
    }));
    const place = { kind: "box" as const, x: 0, y: 0, width: 240, height: 200 };
    for (const zoom of [0.25, 0.33, 0.5, 1, 2]) {
      const names = peopleNamesBox({ objectId: "users", people, place }, zoom);
      expect(areMeeting(placeOne(discussedBox(), [names], zoom), names), `at ${zoom}`).toBe(false);
    }
  });

  test("it covers no other badge, as that of a group around it or of a table that touches it", () => {
    const group = discussedBox({ objectId: "sales", kind: "group", x: -20, y: -50, width: 280 });
    const table = discussedBox();
    const neighbor = discussedBox({ objectId: "orders", x: 240 });
    const boxes = [group, table, neighbor];
    for (const zoom of [0.25, 0.33, 0.5, 1, 2]) {
      const [first, second, third] = placeBadges(boxes, [table, neighbor], zoom).map(boxOfBadge);
      expect(areMeeting(first!, second!), `at ${zoom}`).toBe(false);
      expect(areMeeting(first!, third!), `at ${zoom}`).toBe(false);
      expect(areMeeting(second!, third!), `at ${zoom}`).toBe(false);
    }
  });

  test("the empty part of a group's header is free, and its name is not", () => {
    const region = { x: -20, y: -50, width: 600, height: 300 };
    // At 50% the badge reaches into the header of the group around its table.
    expect(placeOne(discussedBox(), [groupNameBox(region, "Sales")], 0.5).y).toBeLessThan(-20);
    const longName = groupNameBox(region, "Everything about people and their sessions");
    const badge = placeOne(discussedBox(), [longName], 0.5);
    expect(areMeeting(badge, longName)).toBe(false);
  });
});

test("DS-03.3 a badge keeps its size on the screen from 50% up and shrinks with the canvas below", () => {
  const heightOnScreen = (zoom: number) => placeOne(discussedBox(), [], zoom).height * zoom;
  expect(heightOnScreen(2)).toBeCloseTo(badgeHeight);
  expect(heightOnScreen(1)).toBeCloseTo(badgeHeight);
  expect(heightOnScreen(0.5)).toBeCloseTo(badgeHeight);
  expect(heightOnScreen(0.25)).toBeCloseTo(badgeHeight / 2);
});

test("DS-03.1 only the badges in view are drawn", () => {
  const boxes = [
    discussedBox(),
    discussedBox({ objectId: "far", x: 4000 }),
    // Its box is in view and its corner is not.
    discussedBox({ objectId: "wide", x: 100, y: 300, width: 3000 }),
  ];
  const view = { x: -100, y: -100, width: 800, height: 600 };
  const shown = badgesInView(placeBadges(boxes, [], 1), view);
  expect(shown.map(({ objectId }) => objectId)).toEqual(["users"]);
});

test("DS-03.1 a badge writes out numbers up to 99", () => {
  expect([1, 99, 100, 2000].map(badgeText)).toEqual(["1", "99", "99+", "99+"]);
});

test("AI-04.2 the badge of the findings stands behind that of the discussions, and both have room", () => {
  const discussed = discussedBox();
  const both = discussedBox({ findingCount: 12 });
  const found = discussedBox({ openCount: 0, findingCount: 12 });
  const discussionWidth = badgeWidthOf(3, 0);
  expect(findingBadgeOffset(both)).toBeGreaterThan(discussionWidth);
  expect(findingBadgeOffset(found)).toBe(0);
  expect(placeOne(discussed).width).toBe(discussionWidth);
  expect(placeOne(found).width).toBe(badgeWidthOf(12, 0));
  expect(placeOne(both).width).toBe(findingBadgeOffset(both) + badgeWidthOf(12, 0));
});
