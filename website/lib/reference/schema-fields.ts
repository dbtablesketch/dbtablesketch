// Reads the JSON Schemas of the two descriptions, the API's and the tools', into what a page shows
// of them. What a schema says in a keyword this file has no words for is shown as it is written, so
// nothing of a newer description is lost.
import {
  isJsonObject,
  type JsonObject,
  objectIn,
  resolveReference,
} from "../../../scripts/ci/openapi-description";

/** What a page says of a value. */
export type ValueReference = {
  /** The kind of value in words: `string or null`, `list of Table`. */
  typeText: string;
  /** The object of the description that says more, which has a place of its own on the page. */
  objectName: string | null;
  description: string | null;
  /** The only values it can have, as they are written in JSON; none when it is free. */
  allowedValues: string[];
  /** Everything else that holds for it: `at least 1`, `50 when left out`. */
  rules: string[];
  /** What is in it, for an object that is described in place. */
  fields: FieldReference[];
};

export type FieldReference = ValueReference & {
  /** Null for the fields of an object whose names the description leaves open. */
  name: string | null;
  isRequired: boolean;
};

const objectReferencePattern = /^#\/components\/schemas\/([^/]+)$/;

/** The name of the object a schema only points at, or null when it says something itself. */
export function referencedObjectName(schema: unknown): string | null {
  const reference = isJsonObject(schema) ? schema.$ref : undefined;
  return typeof reference === "string"
    ? (objectReferencePattern.exec(reference)?.[1] ?? null)
    : null;
}

type RuleWriter = (value: unknown) => string;

const ruleWriters: Record<string, RuleWriter> = {
  minimum: (value) => `at least ${String(value)}`,
  maximum: (value) => `at most ${String(value)}`,
  minLength: (value) => `at least ${counted(value, "character")}`,
  maxLength: (value) => `at most ${counted(value, "character")}`,
  minItems: (value) => `at least ${counted(value, "entry", "entries")}`,
  maxItems: (value) => `at most ${counted(value, "entry", "entries")}`,
  minProperties: (value) => `at least ${counted(value, "field")}`,
  default: (value) => `${JSON.stringify(value)} when left out`,
  format: (value) => `format ${String(value)}`,
  pattern: (value) => `matches ${String(value)}`,
};

/** The keywords the other parts of a value say. */
const keywordsShownElsewhere = new Set([
  "$ref",
  "type",
  "description",
  "enum",
  "properties",
  "required",
  "items",
  "oneOf",
  "additionalProperties",
]);

function counted(value: unknown, singular: string, plural: string = `${singular}s`): string {
  return `${String(value)} ${value === 1 ? singular : plural}`;
}

function rulesOf(schema: JsonObject): string[] {
  const rules = Object.entries(schema)
    .filter(([keyword]) => !keywordsShownElsewhere.has(keyword))
    .map(([keyword, value]) =>
      Object.hasOwn(ruleWriters, keyword)
        ? ruleWriters[keyword]!(value)
        : `${keyword}: ${JSON.stringify(value)}`,
    );
  return schema.additionalProperties === false ? [...rules, "no other fields"] : rules;
}

function typeNamesOf(schema: JsonObject): string[] {
  const names = Array.isArray(schema.type) ? schema.type : [schema.type];
  return names.filter((name): name is string => typeof name === "string");
}

function readFields(document: JsonObject, schema: JsonObject): FieldReference[] {
  const requiredNames = Array.isArray(schema.required) ? schema.required : [];
  const fields: FieldReference[] = Object.entries(objectIn(schema, "properties")).map(
    ([name, fieldSchema]) => ({
      name,
      isRequired: requiredNames.includes(name),
      ...readValue(document, fieldSchema),
    }),
  );
  if (isJsonObject(schema.additionalProperties)) {
    fields.push({
      name: null,
      isRequired: false,
      ...readValue(document, schema.additionalProperties),
    });
  }
  return fields;
}

/** Reads a schema; one that only names an object of the description becomes a link to it. */
export function readValue(document: JsonObject, schemaOrReference: unknown): ValueReference {
  const objectName = referencedObjectName(schemaOrReference);
  if (objectName !== null) {
    return {
      typeText: objectName,
      objectName,
      description: isJsonObject(schemaOrReference) ? textOf(schemaOrReference.description) : null,
      allowedValues: [],
      rules: [],
      fields: [],
    };
  }
  const schema = resolveReference(document, schemaOrReference);
  const ownRules = rulesOf(schema);
  const description = textOf(schema.description);
  if (Array.isArray(schema.oneOf)) {
    const choices = schema.oneOf.map((choice) => readValue(document, choice));
    return {
      typeText: choices.map((choice) => choice.typeText).join(" or "),
      objectName: choices.find((choice) => choice.objectName !== null)?.objectName ?? null,
      description,
      allowedValues: choices.flatMap((choice) => choice.allowedValues),
      rules: [...ownRules, ...choices.flatMap((choice) => choice.rules)],
      fields: choices.flatMap((choice) => choice.fields),
    };
  }
  const allowedValues = Array.isArray(schema.enum)
    ? schema.enum.map((value) => JSON.stringify(value))
    : [];
  if (schema.items !== undefined) {
    const entry = readValue(document, schema.items);
    const typeNames = typeNamesOf(schema).map((name) =>
      name === "array" ? `list of ${entry.typeText}` : name,
    );
    return {
      typeText: typeNames.join(" or "),
      objectName: entry.objectName,
      description: description ?? entry.description,
      allowedValues: entry.allowedValues,
      rules: [...ownRules, ...entry.rules.map((rule) => `each ${rule}`)],
      fields: entry.fields,
    };
  }
  return {
    typeText: typeNamesOf(schema).join(" or ") || "any value",
    objectName: null,
    description,
    allowedValues,
    rules: ownRules,
    fields: readFields(document, schema),
  };
}

/** Reads a schema in place, also when it only names an object: for a body and for an object itself. */
export function readValueInPlace(document: JsonObject, schemaOrReference: unknown): ValueReference {
  return readValue(document, resolveReference(document, schemaOrReference));
}

export function textOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
