import { expect, test } from "bun:test";

import { usageSiteOrigin } from "@dbtablesketch/usage-analytics";

import { siteOrigin } from "./site-address";

test("WS-11.4 pages are counted under the site's own domain", () => {
  expect(usageSiteOrigin).toBe(siteOrigin);
});
