import { expect, test } from "bun:test";

import { serverReferenceText } from "../../scripts/fixtures/release-with-reference-files";
import { isPlainError, readApiReference, type RouteReference } from "./api-reference";
import { exampleServerAddress } from "./example-server";
import { readValue } from "./schema-fields";

const reference = readApiReference(serverReferenceText("openapi-v1.json"));

function routeNamed(operationId: string): RouteReference {
  const route = reference.routes.find((candidate) => candidate.operationId === operationId);
  if (route === undefined) {
    throw new Error(`The description has no ${operationId}`);
  }
  return route;
}

test("WS-08.2 a route has its scope, parameters, request, answers and error codes", () => {
  const route = routeNamed("createDiagram");
  expect(route).toMatchObject({ method: "POST", path: "/v1/diagrams", scope: "read_write" });
  expect(route.parameters.map(({ name, place }) => [name, place])).toEqual([
    ["Idempotency-Key", "header"],
  ]);
  expect(route.requestBodies[0]?.value.fields.map((field) => field.name)).toContain("ddl");
  const refused = route.answers.find((answer) => answer.status === "403");
  expect(refused?.errorCodes).toEqual(["api_closed", "sign_in_again", "insufficient_scope"]);
  expect(refused?.bodies.map((body) => isPlainError(body.value))).toEqual([true]);
  const invalid = route.answers.find((answer) => answer.status === "422");
  expect(invalid?.bodies.map((body) => isPlainError(body.value))).toEqual([false]);
});

test("WS-08.2 a parameter that is only named in the route is read from where it is described", () => {
  const parameters = routeNamed("listDiagrams").parameters;
  expect(parameters[0]?.rules).toEqual(["at least 1", "at most 100", "50 when left out"]);
  const conditional = reference.routes.flatMap((route) =>
    route.parameters.filter((parameter) => parameter.name === "If-None-Match"),
  );
  expect(conditional.length).toBeGreaterThan(0);
  expect(conditional.every((parameter) => parameter.description !== null)).toBe(true);
});

test("WS-08.2 every object a value names has its own place on the page", () => {
  const objectNames = reference.objects.map((object) => object.name);
  expect(new Set(objectNames).size).toBe(objectNames.length);
  expect(objectNames).toEqual(expect.arrayContaining(["Diagram", "Table", "Column", "ImportNote"]));
});

test("WS-08.4 every example goes to the example server, with the token's variable alone", () => {
  for (const route of reference.routes) {
    expect(route.curlExample).toContain(`'${exampleServerAddress}/v1/`);
    expect(route.curlExample).not.toContain("{diagram_id}");
    expect(route.curlExample.includes('"Authorization: Bearer $DBTABLESKETCH_TOKEN"')).toBe(
      route.scope !== null,
    );
  }
  expect(reference.routes.filter((route) => route.scope === null)).toHaveLength(1);
  expect(reference.routes.find((route) => route.path === "/v1/data-types")?.curlExample).toContain(
    "?dialect=mysql'",
  );
});

test("WS-08.4 a quote in an example's body does not end the text of the shell", () => {
  const document = {
    openapi: "3.1.1",
    paths: {
      "/v1/things": {
        put: {
          requestBody: {
            content: { "application/json": { schema: {}, example: { sql: "DEFAULT 'a'" } } },
          },
        },
      },
    },
  };
  const [route] = readApiReference(JSON.stringify(document)).routes;
  expect(route?.curlExample).toContain("curl --request PUT ");
  expect(route?.curlExample).toContain(String.raw`DEFAULT '\''a'\''`);
});

test("WS-08.2 what a schema says in a keyword without words of its own is still shown", () => {
  expect(readValue({}, { type: "integer", multipleOf: 5 }).rules).toEqual(["multipleOf: 5"]);
});
