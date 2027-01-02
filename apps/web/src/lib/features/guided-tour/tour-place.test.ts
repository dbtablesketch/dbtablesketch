import { expect, test, vi } from "vitest";

vi.mock("$app/paths", () => ({ resolve: (route: string) => `/base${route}` }));

import { createDiagramPlace } from "#lib/storage/diagram-place.ts";

import { createTourPlace } from "./tour-place.ts";

test("NV-10.3 the tour's place is a browser's that keeps nothing, also on a server", () => {
  const place = createTourPlace();

  expect(place.kind).toBe("browser");
  expect(place.isKeptNowhere).toBe(true);
  expect(place.listPath).toBe("/base/");
  expect(place.diagramPath("shop")).toBe("/base/tour");
  expect(place.rememberedName("shop")).not.toBe("shop");
  expect(place.readTableCap).toBeUndefined();
  expect(createDiagramPlace("browser").isKeptNowhere).toBeUndefined();
});
