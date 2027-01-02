import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { GET } from "@/app/schema-patch-contract.json/route";

const repositoryFolder = join(import.meta.dir, "..", "..", "..");

test("AL-03.1 the route answers the bytes of the repository's contract", async () => {
  const response = GET();
  expect(response.headers.get("Content-Type")).toStartWith("application/json");
  const contractFile = join(repositoryFolder, "packages/core-protocol/schema-patch-contract.json");
  const answered = Buffer.from(await response.arrayBuffer());
  expect(answered.equals(readFileSync(contractFile))).toBe(true);
});
