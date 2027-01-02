import { readFileSync } from "node:fs";
import { join } from "node:path";

import { contentRoot } from "@/lib/content-root";

/** The published patch format as its file has it, read when the site is built. */
export function loadSchemaPatchContract(): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    readFileSync(join(contentRoot(), "packages", "core-protocol", "schema-patch-contract.json")),
  );
}
