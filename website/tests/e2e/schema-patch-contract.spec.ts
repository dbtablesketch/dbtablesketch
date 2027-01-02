import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect } from "@playwright/test";

import { test } from "./checkout-site";

const contractFile = join(
  import.meta.dirname,
  "../../../packages/core-protocol/schema-patch-contract.json",
);

test("AL-03.1 the site serves the patch contract, the same bytes as the file", async ({
  checkoutPath,
  request,
}) => {
  const response = await request.get(`${checkoutPath}/schema-patch-contract.json`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect((await response.body()).equals(readFileSync(contractFile))).toBe(true);
});
