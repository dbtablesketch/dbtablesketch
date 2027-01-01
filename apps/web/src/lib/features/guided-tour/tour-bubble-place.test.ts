import { describe, expect, test } from "vitest";

import { doTouch, freeArea, isInside, placeTourBubble, type Box } from "./tour-bubble-place.ts";

const desktop = { width: 1440, height: 900 };
const phone = { width: 360, height: 700 };
const bubbleHeight = 180;

function expectApart(control: Box, pageWindow: { width: number; height: number }) {
  const { bubble, litArea } = placeTourBubble(control, bubbleHeight, pageWindow);
  const bubbleBox = { ...bubble, height: bubbleHeight };
  expect(isInside(bubbleBox, { left: 0, top: 0, ...pageWindow })).toBe(true);
  expect(litArea).not.toBeNull();
  if (litArea) {
    const isApart =
      bubble.left >= litArea.left + litArea.width ||
      bubble.left + bubble.width <= litArea.left ||
      bubble.top >= litArea.top + litArea.height ||
      bubbleBox.top + bubbleHeight <= litArea.top;
    expect(isApart).toBe(true);
  }
  return { bubble, litArea };
}

describe("placeTourBubble", () => {
  test("NV-10.4 goes below a button of the top bar", () => {
    const { bubble } = expectApart({ left: 50, top: 8, width: 40, height: 28 }, desktop);
    expect(bubble).toEqual({ left: 46, top: 52, width: 320 });
  });

  test("NV-10.4 goes right of the left panel and left of the right one", () => {
    expect(
      expectApart({ left: 0, top: 84, width: 360, height: 788 }, desktop).bubble.left,
    ).toBeGreaterThan(360);
    expect(
      expectApart({ left: 1152, top: 84, width: 288, height: 788 }, desktop).bubble.left,
    ).toBeLessThan(1152 - 320);
  });

  test("NV-10.4 goes above a control at the bottom that fills the width", () => {
    const { bubble } = expectApart({ left: 0, top: 860, width: 1440, height: 40 }, desktop);
    expect(bubble.top).toBe(900 - 44 - 12 - bubbleHeight);
  });

  test("NV-10.4 stands at the bottom where no side has room, with the control lit above it", () => {
    const { bubble, litArea } = expectApart(
      { left: 0, top: 44, width: 1440, height: 856 },
      desktop,
    );
    expect(bubble.top).toBe(900 - bubbleHeight - 12);
    expect(litArea?.top).toBe(40);
  });

  test("NV-10.4 stands at the bottom of a phone, and at the top for a control down there", () => {
    const { bubble } = expectApart({ left: 40, top: 8, width: 40, height: 28 }, phone);
    expect(bubble).toEqual({ left: 20, top: 700 - bubbleHeight - 12, width: 320 });
    expect(expectApart({ left: 300, top: 675, width: 50, height: 20 }, phone).bubble.top).toBe(12);
  });

  test("NV-10.4 a step whose control is not there lights nothing", () => {
    expect(placeTourBubble(null, bubbleHeight, desktop).litArea).toBeNull();
  });

  test("NV-10.4 only a narrow window keeps room for the bubble at its bottom", () => {
    expect(freeArea(bubbleHeight, phone).height).toBe(700 - bubbleHeight - 24);
    expect(freeArea(bubbleHeight, desktop).height).toBe(900);
  });
});

test("NV-10.4 a straight line touches what it runs through and nothing beside it", () => {
  const canvas = { left: 100, top: 100, width: 200, height: 200 };
  expect(doTouch({ left: 50, top: 150, width: 100, height: 0 }, canvas)).toBe(true);
  expect(doTouch({ left: 150, top: 50, width: 0, height: 300 }, canvas)).toBe(true);
  expect(doTouch({ left: 50, top: 320, width: 400, height: 0 }, canvas)).toBe(false);
});
