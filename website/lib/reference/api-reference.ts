// What `/api/` shows (WS-08.2), read from the shown release's `openapi-v1.json`. Everything on the
// page that is about a route comes from here, so nothing is written by hand.
import {
  httpMethods,
  isJsonObject,
  type JsonObject,
  objectIn,
  resolveReference,
} from "../../../scripts/ci/openapi-description";
import { tokenVariable } from "@dbtablesketch/core-protocol/agent-setup-texts";

import { exampleServerAddress } from "./example-server";
import {
  type FieldReference,
  readValue,
  readValueInPlace,
  textOf,
  type ValueReference,
} from "./schema-fields";

export type ExampleReference = {
  /** What the example shows, when the description has several. */
  title: string | null;
  text: string;
};

export type BodyReference = {
  contentType: string;
  value: ValueReference;
  examples: ExampleReference[];
};

export type AnswerReference = {
  status: string;
  description: string;
  /** The codes a program tells the errors of this status apart by; none for an answer with data. */
  errorCodes: string[];
  headers: FieldReference[];
  bodies: BodyReference[];
};

export type ParameterReference = FieldReference & {
  name: string;
  /** Where it is sent: `path`, `query` or `header`. */
  place: string;
  example: string | null;
};

export type RouteReference = {
  /** Its name in the description, and the id of its section. */
  operationId: string;
  method: string;
  path: string;
  summary: string;
  description: string | null;
  /** The scope the token needs, or null for a route that needs no token. */
  scope: string | null;
  parameters: ParameterReference[];
  requestBodies: BodyReference[];
  answers: AnswerReference[];
  curlExample: string;
};

export type ObjectReference = { name: string; value: ValueReference };

export type ApiReference = {
  summary: string | null;
  description: string | null;
  /** What a token is and which scopes it can have. */
  tokenDescription: string | null;
  routes: RouteReference[];
  /** The objects that the bodies and other objects name, in the description's order. */
  objects: ObjectReference[];
};

function exampleTextOf(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function readBodies(document: JsonObject, parent: JsonObject): BodyReference[] {
  return Object.entries(objectIn(parent, "content")).map(([contentType, content]) => {
    const media = isJsonObject(content) ? content : {};
    const namedExamples = Object.values(objectIn(media, "examples")).map((namedExample) => {
      const example = resolveReference(document, namedExample);
      return { title: textOf(example.summary), text: exampleTextOf(example.value) };
    });
    return {
      contentType,
      value: readValueInPlace(document, media.schema),
      examples:
        media.example === undefined
          ? namedExamples
          : [{ title: null, text: exampleTextOf(media.example) }, ...namedExamples],
    };
  });
}

function readErrorCodes(document: JsonObject, answer: JsonObject): string[] {
  return Object.values(objectIn(answer, "content")).flatMap((content) => {
    const schema = resolveReference(document, isJsonObject(content) ? content.schema : undefined);
    const error = resolveReference(document, objectIn(schema, "properties").error);
    const code = resolveReference(document, objectIn(error, "properties").code);
    return Array.isArray(code.enum) ? code.enum.map(String) : [];
  });
}

function readAnswer(document: JsonObject, status: string, value: unknown): AnswerReference {
  const answer = resolveReference(document, value);
  return {
    status,
    description: textOf(answer.description) ?? "",
    errorCodes: readErrorCodes(document, answer),
    headers: Object.entries(objectIn(answer, "headers")).map(([name, headerValue]) => {
      const header = resolveReference(document, headerValue);
      return {
        ...readValue(document, header.schema),
        name,
        isRequired: header.required === true,
        description: textOf(header.description),
      };
    }),
    bodies: readBodies(document, answer),
  };
}

function readParameter(document: JsonObject, value: unknown): ParameterReference {
  const parameter = resolveReference(document, value);
  const schemaValue = readValue(document, parameter.schema);
  return {
    ...schemaValue,
    name: String(parameter.name),
    place: String(parameter.in),
    isRequired: parameter.required === true,
    description: textOf(parameter.description) ?? schemaValue.description,
    example: parameter.example === undefined ? null : exampleTextOf(parameter.example),
  };
}

function readScope(operation: JsonObject): string | null {
  const requirements: unknown[] = Array.isArray(operation.security) ? operation.security : [];
  const scopes = requirements.flatMap((requirement) =>
    isJsonObject(requirement) ? Object.values(requirement).flat() : [],
  );
  return scopes.length === 0 ? null : scopes.join(", ");
}

/** A text as one word of a shell, whatever is in it. */
function shellQuoted(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

/** What an example sends for a parameter: its own example, or the first value it can have. */
function exampleValueOf(parameter: ParameterReference): string {
  if (parameter.example !== null) {
    return parameter.example;
  }
  const [firstValue] = parameter.allowedValues;
  return firstValue === undefined ? parameter.name : String(JSON.parse(firstValue));
}

/** One request with `curl`, with what the route cannot go without. */
function curlExampleOf(route: Omit<RouteReference, "curlExample">): string {
  const neededParameters = route.parameters.filter((parameter) => parameter.isRequired);
  const path = neededParameters
    .filter((parameter) => parameter.place === "path")
    .reduce(
      (filledPath, parameter) =>
        filledPath.replace(`{${parameter.name}}`, encodeURIComponent(exampleValueOf(parameter))),
      route.path,
    );
  const query = new URLSearchParams(
    neededParameters
      .filter((parameter) => parameter.place === "query")
      .map((parameter) => [parameter.name, exampleValueOf(parameter)]),
  ).toString();
  const address = `${exampleServerAddress}${path}${query === "" ? "" : `?${query}`}`;
  const [body] = route.requestBodies;
  const bodyText = body?.examples[0]?.text;
  // curl sends GET by itself, and POST when there is a body.
  const usualMethod = bodyText === undefined ? "GET" : "POST";
  return [
    `curl ${route.method === usualMethod ? "" : `--request ${route.method} `}${shellQuoted(address)}`,
    ...(route.scope === null ? [] : [`--header "Authorization: Bearer $${tokenVariable}"`]),
    ...neededParameters
      .filter((parameter) => parameter.place === "header")
      .map(
        (parameter) => `--header ${shellQuoted(`${parameter.name}: ${exampleValueOf(parameter)}`)}`,
      ),
    ...(body === undefined || bodyText === undefined
      ? []
      : [
          `--header ${shellQuoted(`Content-Type: ${body.contentType}`)}`,
          `--data ${shellQuoted(bodyText)}`,
        ]),
  ].join(" \\\n  ");
}

function readRoute(
  document: JsonObject,
  { path, method, pathItem }: { path: string; method: string; pathItem: JsonObject },
): RouteReference {
  const operation = objectIn(pathItem, method);
  const sharedParameters: unknown[] = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];
  const ownParameters: unknown[] = Array.isArray(operation.parameters) ? operation.parameters : [];
  const route = {
    operationId: textOf(operation.operationId) ?? `${method}${path.replace(/[^a-z0-9]+/gi, "-")}`,
    method: method.toUpperCase(),
    path,
    summary: textOf(operation.summary) ?? path,
    description: textOf(operation.description),
    scope: readScope(operation),
    parameters: [...sharedParameters, ...ownParameters].map((parameter) =>
      readParameter(document, parameter),
    ),
    requestBodies: readBodies(document, resolveReference(document, operation.requestBody)),
    answers: Object.entries(objectIn(operation, "responses")).map(([status, answer]) =>
      readAnswer(document, status, answer),
    ),
  };
  return { ...route, curlExample: curlExampleOf(route) };
}

/** The names of the objects that stand in a value, at any depth. */
function objectNamesIn(value: ValueReference): string[] {
  return [
    ...(value.objectName === null ? [] : [value.objectName]),
    ...value.fields.flatMap(objectNamesIn),
  ];
}

function readObjects(document: JsonObject, routes: RouteReference[]): ObjectReference[] {
  const schemas = objectIn(objectIn(document, "components"), "schemas");
  const objectsByName = new Map<string, ObjectReference>();
  const namesToRead = routes.flatMap((route) =>
    [...route.requestBodies, ...route.answers.flatMap((answer) => answer.bodies)].flatMap((body) =>
      objectNamesIn(body.value),
    ),
  );
  for (let name = namesToRead.pop(); name !== undefined; name = namesToRead.pop()) {
    if (!objectsByName.has(name)) {
      const value = readValueInPlace(document, schemas[name]);
      objectsByName.set(name, { name, value });
      namesToRead.push(...objectNamesIn(value));
    }
  }
  return Object.keys(schemas).flatMap((name) => objectsByName.get(name) ?? []);
}

/** Reads the text of `openapi-v1.json`, which the release step has checked already. */
export function readApiReference(openApiText: string): ApiReference {
  const document = JSON.parse(openApiText) as JsonObject;
  const info = objectIn(document, "info");
  const routes = Object.entries(objectIn(document, "paths")).flatMap(([path, value]) => {
    const pathItem = isJsonObject(value) ? value : {};
    return Object.keys(pathItem)
      .filter((name) => httpMethods.some((method) => method === name))
      .map((method) => readRoute(document, { path, method, pathItem }));
  });
  const securitySchemes = objectIn(objectIn(document, "components"), "securitySchemes");
  return {
    summary: textOf(info.summary),
    description: textOf(info.description),
    tokenDescription: textOf(objectIn(securitySchemes, "apiToken").description),
    routes,
    objects: readObjects(document, routes),
  };
}

/** Whether an answer's body is only a code and a message, which its status and codes say already. */
export function isPlainError(value: ValueReference): boolean {
  const [error, ...otherFields] = value.fields;
  return (
    error?.name === "error" &&
    otherFields.length === 0 &&
    error.fields.every((field) => field.name === "code" || field.name === "message")
  );
}
