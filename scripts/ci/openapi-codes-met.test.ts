import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { codesNeverMet, describedCodes } from "./openapi-codes-met";
import { apiDescriptionFile, type JsonObject } from "./openapi-description";

const published = JSON.parse(
  readFileSync(join(import.meta.dir, "..", "..", apiDescriptionFile), "utf8"),
) as JsonObject;

test("AP-11.3 the listed codes are those of each request, status and field", () => {
  const codes = describedCodes(published);
  for (const line of [
    "GET /v1/openapi.json 409 setup_required",
    "GET /v1/diagrams 401 unauthenticated",
    "GET /v1/diagrams 401 invalid_token",
    "GET /v1/diagrams 422 invalid_fields",
    "GET /v1/diagrams 422 limit: limit_invalid",
    "GET /v1/diagrams/{diagram_id} 404 not_found",
  ]) {
    expect(codes).toContain(line);
  }
  expect(new Set(codes).size).toBe(codes.length);
});

test("AP-11.3 a listed code that no test ever got is named", () => {
  const codes = describedCodes(published);
  const record = [...codes, codes[0], "GET /v1/other 404 not_found", ""].join("\n");
  expect(codesNeverMet(published, record)).toEqual([]);
  const missing = "GET /v1/diagrams 422 limit: limit_invalid";
  expect(codesNeverMet(published, record.replace(`${missing}\n`, ""))).toEqual([missing]);
  expect(codesNeverMet(published, "")).toEqual(codes);
});

test("AP-11.3 an error that lists no code is refused", () => {
  const description = {
    paths: {
      "/v1/diagrams": {
        get: { responses: { "404": { content: { "application/json": { schema: {} } } } } },
      },
    },
  };
  expect(() => describedCodes(description)).toThrow(
    "GET /v1/diagrams 404 does not list its codes.",
  );
});
