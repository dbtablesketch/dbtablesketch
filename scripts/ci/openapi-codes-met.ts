// Each error code the API's description lists (`crates/dbtablesketch-server/openapi/v1.json`) was
// answered to some Rust test, for that request and status (AP-11.3): a code nobody ever gets is a
// promise nobody has tried. The other way round, a code that is not listed, fails the test that gets
// it. The tests write what they get to the file `DBTABLESKETCH_V1_CODE_RECORD` names
// (`tests/common/openapi_answers.rs`).
//
//     bun scripts/ci/openapi-codes-met.ts <the file>
//
// AC: AP-11.3
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  apiDescriptionFile,
  httpMethods,
  isJsonObject,
  objectIn,
  resolveReference,
  type JsonObject,
} from "./openapi-description";

const repositoryRoot = join(import.meta.dir, "..", "..");

function listedCodes(schema: JsonObject, place: string): string[] {
  const code = objectIn(objectIn(schema, "properties"), "code");
  if (!Array.isArray(code["enum"])) {
    throw new Error(`${place} does not list its codes.`);
  }
  return code["enum"].map(String);
}

/**
 * A line for each code the description lists, as the tests write them: `GET /v1/diagrams 422
 * invalid_fields`, and for a field's code `GET /v1/diagrams 422 limit: limit_invalid`.
 */
export function describedCodes(description: JsonObject): string[] {
  const lines: string[] = [];
  const resolved = (value: unknown) => resolveReference(description, value);
  for (const [path, pathItem] of Object.entries(objectIn(description, "paths"))) {
    for (const method of httpMethods) {
      const operation = isJsonObject(pathItem) ? pathItem[method] : undefined;
      if (!isJsonObject(operation)) {
        continue;
      }
      for (const [status, response] of Object.entries(objectIn(operation, "responses"))) {
        if (!/^[45]/.test(status)) {
          continue;
        }
        const place = `${method.toUpperCase()} ${path} ${status}`;
        const content = objectIn(objectIn(resolved(response), "content"), "application/json");
        const schema = resolved(content["schema"]);
        const error = resolved(objectIn(schema, "properties")["error"]);
        lines.push(...listedCodes(error, place).map((code) => `${place} ${code}`));
        const fields = resolved(objectIn(error, "properties")["fields"]);
        for (const [name, field] of Object.entries(objectIn(fields, "properties"))) {
          const codes = listedCodes(resolved(field), `${place} ${name}`);
          lines.push(...codes.map((code) => `${place} ${name}: ${code}`));
        }
      }
    }
  }
  return lines;
}

/** The listed codes that no line of the tests' record has. */
export function codesNeverMet(description: JsonObject, record: string): string[] {
  const metLines = new Set(record.split("\n"));
  return describedCodes(description).filter((line) => !metLines.has(line));
}

if (import.meta.main) {
  const recordFile = process.argv[2];
  if (!recordFile) {
    console.error("Usage: bun scripts/ci/openapi-codes-met.ts <the file the tests wrote>");
    process.exit(1);
  }
  const description = JSON.parse(
    readFileSync(join(repositoryRoot, apiDescriptionFile), "utf8"),
  ) as JsonObject;
  const neverMet = codesNeverMet(description, readFileSync(recordFile, "utf8"));
  if (neverMet.length > 0) {
    console.error(`No test ever got these codes of ${apiDescriptionFile}:\n${neverMet.join("\n")}`);
    process.exit(1);
  }
  console.log(`The tests got each of the ${describedCodes(description).length} listed codes.`);
}
