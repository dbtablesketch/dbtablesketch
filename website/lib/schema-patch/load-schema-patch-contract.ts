import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The published patch format as its file has it, read when the site is built (in website/). */
export function loadSchemaPatchContract(): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    readFileSync(
      join(process.cwd(), "..", "packages", "core-protocol", "schema-patch-contract.json"),
    ),
  );
}
