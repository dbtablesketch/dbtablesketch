import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { descriptionBreaks, readStableDescription } from "./openapi-breaks";
import { apiDescriptionFile, type JsonObject } from "./openapi-description";

const repositoryRoot = join(import.meta.dir, "..", "..");
const scratchFolder = mkdtempSync(join(tmpdir(), "openapi-breaks-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

/** A small API with a request that has a query and one that has a body. */
function exampleDescription() {
  return {
    openapi: "3.1.1",
    paths: {
      "/v1/diagrams": {
        get: {
          security: [{ apiToken: ["read"] }],
          parameters: [
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
            },
            {
              name: "level",
              in: "query",
              schema: { type: "string", enum: ["simple", "detailed"] },
            },
          ],
          responses: {
            "200": {
              headers: { ETag: { required: true, schema: { type: "string" } } },
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Diagram" } },
                "text/markdown": { schema: { type: "string" } },
              },
            },
            "404": {
              content: { "application/json": { schema: { $ref: "#/components/schemas/Refusal" } } },
            },
          },
        } as JsonObject,
        post: {
          security: [{ apiToken: ["read_write"] }],
          requestBody: {
            content: { "application/json": { schema: { $ref: "#/components/schemas/Input" } } },
          },
          responses: { "201": { description: "It is made." } },
        } as JsonObject,
      } as JsonObject,
    } as JsonObject,
    components: {
      schemas: {
        Diagram: {
          type: "object",
          required: ["name", "group"],
          properties: {
            name: { type: "string" },
            note: { type: ["string", "null"] },
            group: { oneOf: [{ $ref: "#/components/schemas/Group" }, { type: "null" }] },
            parts: { type: "array", items: { $ref: "#/components/schemas/Diagram" } },
          } as JsonObject,
        } as JsonObject,
        Group: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string" } } as JsonObject,
        } as JsonObject,
        Refusal: {
          type: "object",
          properties: { code: { type: "string", enum: ["not_found", "gone"] } } as JsonObject,
        } as JsonObject,
        Input: {
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string", maxLength: 200 },
            dialect: { type: "string", enum: ["mysql", "sqlite"] },
          } as JsonObject,
        } as JsonObject,
      },
    },
  };
}

type Description = ReturnType<typeof exampleDescription>;

/** The object at the end of the keys, to be changed there. */
function objectAt(description: Description, ...keys: (string | number)[]): JsonObject {
  let found: unknown = description;
  for (const key of keys) {
    found = (found as JsonObject)[key];
  }
  return found as JsonObject;
}

const listPath = ["paths", "/v1/diagrams"];
const schemas = ["components", "schemas"];

function breaksOf(change: (description: Description) => void): string[] {
  const changed = exampleDescription();
  change(changed);
  return descriptionBreaks(exampleDescription(), changed);
}

const breakingChanges: [string, (description: Description) => void, string][] = [
  [
    "a gone path",
    (description) => delete description.paths["/v1/diagrams"],
    "/v1/diagrams: the path is gone",
  ],
  [
    "a gone method",
    (description) => delete objectAt(description, ...listPath)["post"],
    "POST /v1/diagrams: the method is gone",
  ],
  [
    "a gone answer",
    (description) => delete objectAt(description, ...listPath, "get", "responses")["404"],
    "GET /v1/diagrams: the answer 404 is gone",
  ],
  [
    "a gone form of an answer",
    (description) =>
      delete objectAt(description, ...listPath, "get", "responses", "200", "content")[
        "text/markdown"
      ],
    "GET /v1/diagrams 200: the form text/markdown is gone",
  ],
  [
    "a gone header",
    (description) =>
      delete objectAt(description, ...listPath, "get", "responses", "200", "headers")["ETag"],
    "GET /v1/diagrams 200: the header ETag is gone",
  ],
  [
    "a gone field of an answer",
    (description) => delete objectAt(description, ...schemas, "Diagram", "properties")["note"],
    "GET /v1/diagrams 200: the field note is gone",
  ],
  [
    "a field that can be missing now",
    (description) => (objectAt(description, ...schemas, "Diagram")["required"] = ["group"]),
    'GET /v1/diagrams 200: the field "name" is not always there any more',
  ],
  [
    "a gone field behind a reference that can be null",
    (description) => delete objectAt(description, ...schemas, "Group", "properties")["id"],
    "GET /v1/diagrams 200.group: the field id is gone",
  ],
  [
    "a gone error code",
    (description) =>
      (objectAt(description, ...schemas, "Refusal", "properties", "code")["enum"] = ["not_found"]),
    'GET /v1/diagrams 404.code: the value "gone" is gone',
  ],
  [
    "a changed type in an answer",
    (description) =>
      (objectAt(description, ...schemas, "Diagram", "properties", "name")["type"] = "integer"),
    "GET /v1/diagrams 200.name: the type changed from string to integer",
  ],
  [
    "null in an answer that never had it",
    (description) =>
      (objectAt(description, ...schemas, "Diagram", "properties", "name")["type"] = [
        "string",
        "null",
      ]),
    "GET /v1/diagrams 200.name: the type changed from string to null or string",
  ],
  [
    "a new form of a field in an answer",
    (description) =>
      (objectAt(description, ...schemas, "Diagram", "properties", "group")["oneOf"] = [
        { $ref: "#/components/schemas/Group" },
        { type: "null" },
        { type: "string" },
      ]),
    "GET /v1/diagrams 200.group: 1 new oneOf forms",
  ],
  [
    "a gone parameter",
    (description) =>
      (objectAt(description, ...listPath, "get")["parameters"] = [
        { name: "limit", in: "query", schema: { type: "integer" } },
      ]),
    "GET /v1/diagrams: the query parameter level is gone",
  ],
  [
    "a parameter that is newly required",
    (description) =>
      (objectAt(description, ...listPath, "get", "parameters", 0)["required"] = true),
    "GET /v1/diagrams: the query parameter limit is newly required",
  ],
  [
    "an accepted value that is gone",
    (description) =>
      (objectAt(description, ...listPath, "get", "parameters", 1, "schema")["enum"] = ["simple"]),
    'GET /v1/diagrams, query parameter level: the value "detailed" is gone',
  ],
  [
    "a narrower limit",
    (description) =>
      (objectAt(description, ...listPath, "get", "parameters", 0, "schema")["maximum"] = 20),
    "GET /v1/diagrams, query parameter limit: maximum is 20 now, which accepts less",
  ],
  [
    "another default",
    (description) =>
      (objectAt(description, ...listPath, "get", "parameters", 0, "schema")["default"] = 10),
    "GET /v1/diagrams, query parameter limit: the default changed from 50 to 10",
  ],
  [
    "a changed type in a request",
    (description) =>
      (objectAt(description, ...schemas, "Input", "properties", "name")["type"] = "integer"),
    "POST /v1/diagrams, body.name: the type changed from string to integer",
  ],
  [
    "a gone field of a request",
    (description) => delete objectAt(description, ...schemas, "Input", "properties")["dialect"],
    "POST /v1/diagrams, body: the field dialect is gone",
  ],
  [
    "a field of a request that is newly required",
    (description) => (objectAt(description, ...schemas, "Input")["required"] = ["name", "dialect"]),
    'POST /v1/diagrams, body: the field "dialect" is newly required',
  ],
  [
    "a body that is newly required",
    (description) => (objectAt(description, ...listPath, "post", "requestBody")["required"] = true),
    "POST /v1/diagrams: a body is newly required",
  ],
  [
    "a higher scope",
    (description) =>
      (objectAt(description, ...listPath, "get")["security"] = [{ apiToken: ["read_write"] }]),
    "GET /v1/diagrams: it needs more than apiToken, apiToken:read",
  ],
];

const additions: [string, (description: Description) => void][] = [
  ["a path", (description) => (description.paths["/v1/teams"] = { get: { responses: {} } })],
  ["a method", (description) => (objectAt(description, ...listPath)["delete"] = { responses: {} })],
  [
    "an answer",
    (description) =>
      (objectAt(description, ...listPath, "get", "responses")["429"] = { description: "Wait." }),
  ],
  [
    "a field of an answer",
    (description) =>
      (objectAt(description, ...schemas, "Diagram", "properties")["color"] = { type: "string" }),
  ],
  [
    "a field that is always there now",
    (description) =>
      (objectAt(description, ...schemas, "Diagram")["required"] = ["name", "group", "note"]),
  ],
  [
    "an error code",
    (description) =>
      (objectAt(description, ...schemas, "Refusal", "properties", "code")["enum"] = [
        "moved",
        "gone",
        "not_found",
      ]),
  ],
  [
    "an optional field of a request, an accepted value, a wider limit and type",
    (description) => {
      const fields = objectAt(description, ...schemas, "Input", "properties");
      fields["message"] = { type: "string" };
      fields["dialect"] = { type: "string", enum: ["sqlite", "mysql", "mariadb"] };
      fields["name"] = { type: ["string", "null"], maxLength: 300 };
    },
  ],
  [
    "a field of a request that may be left out now, and a lower scope",
    (description) => {
      objectAt(description, ...schemas, "Input")["required"] = [];
      objectAt(description, ...listPath, "post")["security"] = [{ apiToken: ["read_write"] }, {}];
    },
  ],
  [
    "a schema under another name",
    (description) => {
      const named = objectAt(description, ...schemas);
      named["Folder"] = named["Group"];
      objectAt(description, ...schemas, "Diagram", "properties")["group"] = {
        oneOf: [{ type: "null" }, { $ref: "#/components/schemas/Folder" }],
      };
    },
  ],
];

describe("AP-11.4 what breaks a program", () => {
  test("AP-11.4 the same description breaks nothing", () => {
    expect(breaksOf(() => {})).toEqual([]);
    const published = JSON.parse(
      readFileSync(join(repositoryRoot, apiDescriptionFile), "utf8"),
    ) as JsonObject;
    expect(descriptionBreaks(published, structuredClone(published))).toEqual([]);
  });

  for (const [name, change, expected] of breakingChanges) {
    test(`AP-11.4 ${name} is a break`, () => {
      expect(breaksOf(change)).toContain(expected);
    });
  }

  for (const [name, change] of additions) {
    test(`AP-11.4 ${name} can be added`, () => {
      expect(breaksOf(change)).toEqual([]);
    });
  }
});

function runGit(folder: string, ...gitArguments: string[]) {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
  const result = spawnSync("git", [...identity, ...gitArguments], {
    cwd: folder,
    encoding: "utf8",
  });
  expect(result.status, result.stderr).toBe(0);
}

/** A repository with one commit that has this description, and a tag on it. */
function makeRelease(name: string, tag: string, description: JsonObject): string {
  const folder = join(scratchFolder, name);
  const file = join(folder, apiDescriptionFile);
  mkdirSync(dirname(file), { recursive: true });
  runGit(folder, "init", "--quiet");
  writeFileSync(file, JSON.stringify(description));
  runGit(folder, "add", ".");
  runGit(folder, "commit", "--quiet", "--no-gpg-sign", "-m", "first");
  runGit(folder, "tag", tag);
  return folder;
}

test("AP-11.4 before the first stable release there is nothing to compare with", () => {
  const remote = makeRelease("only-a-beta", "v0.5.0-beta.1", {});
  const checkout = makeRelease("checkout-of-a-beta", "local", {});
  expect(readStableDescription(checkout, remote)).toEqual({ kind: "no_stable_release" });
});

test("AP-11.4 the description is that of the last stable release", () => {
  const description = exampleDescription();
  const remote = makeRelease("a-release", "v1.0.0", description);
  const checkout = makeRelease("checkout-of-a-release", "local", {});
  expect(readStableDescription(checkout, remote)).toEqual({
    kind: "found",
    tag: "v1.0.0",
    description,
  });
});
