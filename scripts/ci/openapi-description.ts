// How the checks of `/v1` read the API's description (AP-11).

/** Where the description is, relative to the repository root. */
export const apiDescriptionFile = "crates/dbtablesketch-server/openapi/v1.json";

/** The methods a path of an OpenAPI 3.1 document can have. */
export const httpMethods = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
] as const;

export type JsonObject = { [name: string]: unknown };

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The object this one has under the name, or an empty one. */
export function objectIn(parent: JsonObject, name: string): JsonObject {
  const value = parent[name];
  return isJsonObject(value) ? value : {};
}

/**
 * The object itself or what its `$ref` names in the document, with what stands beside the `$ref`
 * kept; an empty object for anything else.
 */
export function resolveReference(document: JsonObject, value: unknown): JsonObject {
  if (!isJsonObject(value)) {
    return {};
  }
  const { $ref: reference, ...besideReference } = value;
  if (typeof reference !== "string") {
    return value;
  }
  let found: unknown = document;
  for (const part of reference.replace(/^#\//, "").split("/")) {
    const name = part.replaceAll("~1", "/").replaceAll("~0", "~");
    found = isJsonObject(found) ? found[name] : undefined;
  }
  if (!isJsonObject(found)) {
    throw new Error(`The document has no ${reference}`);
  }
  return { ...resolveReference(document, found), ...besideReference };
}
