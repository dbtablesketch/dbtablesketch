// From 1.0.0 on `/v1` breaks nothing (AP-11.4): compares the API's description
// (`crates/dbtablesketch-server/openapi/v1.json`) with that of the last stable release. It fails when
// a path, a method, a field, an error code or an accepted value is gone, a type changed, or a request
// needs something new. Adding is allowed. Before the first stable release there is nothing to compare
// with. When GitHub does not give the release (`stable-release.ts`), the check warns and passes, so
// that a pull request does not fail for it.
//
//     bun scripts/ci/openapi-breaks.ts
//
// AC: AP-11.4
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
import { fetchStableRelease, type NoStableRelease } from "./stable-release";

const repositoryRoot = join(import.meta.dir, "..", "..");

/**
 * Who sends what the schema describes. A request may be allowed more than before and an answer may
 * have more than before, so the same change can break the one and not the other.
 */
type Sender = "program" | "server";

/** Limits of a value a program sends, which may only become wider. */
const lowestLimits = ["minimum", "exclusiveMinimum", "minLength", "minItems", "minProperties"];
const highestLimits = ["maximum", "exclusiveMaximum", "maxLength", "maxItems", "maxProperties"];

function listIn(parent: JsonObject, name: string): unknown[] {
  const value = parent[name];
  return Array.isArray(value) ? value : [];
}

/** The members of the first list that the second one lacks, compared as JSON. */
function missingFrom(before: unknown[], after: unknown[]): string[] {
  const kept = new Set(after.map((value) => JSON.stringify(value)));
  return before.map((value) => JSON.stringify(value)).filter((value) => !kept.has(value));
}

/** What the scopes of a request are, each as `<scheme>:<scope>`, for each way to be let in. */
function waysIn(document: JsonObject, operation: JsonObject): string[][] {
  const security = operation["security"] ?? document["security"];
  const requirements = Array.isArray(security) ? security.filter(isJsonObject) : [];
  if (requirements.length === 0) {
    return [[]];
  }
  return requirements.map((requirement) =>
    Object.entries(requirement).flatMap(([scheme, scopes]) => [
      scheme,
      ...(Array.isArray(scopes) ? scopes.map((scope) => `${scheme}:${scope}`) : []),
    ]),
  );
}

/** Compares two descriptions, and gathers what the newer one breaks. */
class DescriptionComparison {
  readonly breaks: string[] = [];

  constructor(
    private readonly before: JsonObject,
    private readonly after: JsonObject,
  ) {}

  comparePaths(): void {
    const pathsAfter = objectIn(this.after, "paths");
    for (const [path, itemBefore] of Object.entries(objectIn(this.before, "paths"))) {
      const itemAfter = pathsAfter[path];
      if (!isJsonObject(itemBefore)) {
        continue;
      }
      if (!isJsonObject(itemAfter)) {
        this.breaks.push(`${path}: the path is gone`);
        continue;
      }
      for (const method of httpMethods) {
        const operationBefore = itemBefore[method];
        if (!isJsonObject(operationBefore)) {
          continue;
        }
        const place = `${method.toUpperCase()} ${path}`;
        const operationAfter = itemAfter[method];
        if (!isJsonObject(operationAfter)) {
          this.breaks.push(`${place}: the method is gone`);
          continue;
        }
        this.compareScopes(place, operationBefore, operationAfter);
        this.compareParameters(
          place,
          [...listIn(itemBefore, "parameters"), ...listIn(operationBefore, "parameters")],
          [...listIn(itemAfter, "parameters"), ...listIn(operationAfter, "parameters")],
        );
        this.compareRequestBodies(place, operationBefore, operationAfter);
        this.compareResponses(place, operationBefore, operationAfter);
      }
    }
  }

  private compareScopes(place: string, before: JsonObject, after: JsonObject): void {
    const waysAfter = waysIn(this.after, after);
    for (const wayBefore of waysIn(this.before, before)) {
      if (!waysAfter.some((way) => way.every((scope) => wayBefore.includes(scope)))) {
        const letIn = wayBefore.join(", ") || "nothing";
        this.breaks.push(`${place}: it needs more than ${letIn}`);
      }
    }
  }

  private parametersByName(document: JsonObject, parameters: unknown[]): Map<string, JsonObject> {
    return new Map(
      parameters
        .map((parameter) => resolveReference(document, parameter))
        .map((parameter) => [`${parameter["in"]} parameter ${parameter["name"]}`, parameter]),
    );
  }

  private compareParameters(place: string, before: unknown[], after: unknown[]): void {
    const parametersBefore = this.parametersByName(this.before, before);
    const parametersAfter = this.parametersByName(this.after, after);
    for (const [name, parameterBefore] of parametersBefore) {
      const parameterAfter = parametersAfter.get(name);
      if (parameterAfter === undefined) {
        this.breaks.push(`${place}: the ${name} is gone`);
        continue;
      }
      this.compareSchemas(
        `${place}, ${name}`,
        parameterBefore["schema"],
        parameterAfter["schema"],
        "program",
      );
    }
    for (const [name, parameterAfter] of parametersAfter) {
      const wasRequired = parametersBefore.get(name)?.["required"] === true;
      if (parameterAfter["required"] === true && !wasRequired) {
        this.breaks.push(`${place}: the ${name} is newly required`);
      }
    }
  }

  private compareRequestBodies(place: string, before: JsonObject, after: JsonObject): void {
    const bodyBefore = resolveReference(this.before, before["requestBody"]);
    const bodyAfter = resolveReference(this.after, after["requestBody"]);
    if (bodyAfter["required"] === true && bodyBefore["required"] !== true) {
      this.breaks.push(`${place}: a body is newly required`);
    }
    this.compareContents(`${place}, body`, bodyBefore, bodyAfter, "program");
  }

  private compareResponses(place: string, before: JsonObject, after: JsonObject): void {
    const responsesAfter = objectIn(after, "responses");
    for (const [status, response] of Object.entries(objectIn(before, "responses"))) {
      if (!(status in responsesAfter)) {
        this.breaks.push(`${place}: the answer ${status} is gone`);
        continue;
      }
      const responseBefore = resolveReference(this.before, response);
      const responseAfter = resolveReference(this.after, responsesAfter[status]);
      const responsePlace = `${place} ${status}`;
      this.compareHeaders(responsePlace, responseBefore, responseAfter);
      this.compareContents(responsePlace, responseBefore, responseAfter, "server");
    }
  }

  private compareHeaders(place: string, before: JsonObject, after: JsonObject): void {
    const headersAfter = objectIn(after, "headers");
    for (const [name, header] of Object.entries(objectIn(before, "headers"))) {
      if (!(name in headersAfter)) {
        this.breaks.push(`${place}: the header ${name} is gone`);
        continue;
      }
      const headerBefore = resolveReference(this.before, header);
      const headerAfter = resolveReference(this.after, headersAfter[name]);
      if (headerBefore["required"] === true && headerAfter["required"] !== true) {
        this.breaks.push(`${place}: the header ${name} is not always there any more`);
      }
      const headerPlace = `${place}, header ${name}`;
      this.compareSchemas(headerPlace, headerBefore["schema"], headerAfter["schema"], "server");
    }
  }

  private compareContents(
    place: string,
    before: JsonObject,
    after: JsonObject,
    sender: Sender,
  ): void {
    const contentsAfter = objectIn(after, "content");
    for (const [mediaType, content] of Object.entries(objectIn(before, "content"))) {
      const contentAfter = contentsAfter[mediaType];
      if (!isJsonObject(content) || !isJsonObject(contentAfter)) {
        this.breaks.push(`${place}: the form ${mediaType} is gone`);
        continue;
      }
      this.compareSchemas(place, content["schema"], contentAfter["schema"], sender);
    }
  }

  /** `comparedPairs` holds the named schemas this one stands in, since a schema can hold itself. */
  private compareSchemas(
    place: string,
    schemaBefore: unknown,
    schemaAfter: unknown,
    sender: Sender,
    comparedPairs: readonly string[] = [],
  ): void {
    const referencePair = [schemaBefore, schemaAfter]
      .map((schema) => (isJsonObject(schema) ? schema["$ref"] : undefined))
      .join(" and ");
    if (referencePair !== " and " && comparedPairs.includes(referencePair)) {
      return;
    }
    const pairs = [...comparedPairs, referencePair];
    const before = resolveReference(this.before, schemaBefore);
    const after = resolveReference(this.after, schemaAfter);

    this.compareTypes(place, before, after, sender);
    this.compareValues(place, before, after, sender);
    if (sender === "program") {
      this.compareLimits(place, before, after);
    }
    this.compareFields(place, before, after, sender, pairs);
    if (isJsonObject(before["items"]) && isJsonObject(after["items"])) {
      this.compareSchemas(`${place}[]`, before["items"], after["items"], sender, pairs);
    }
    if (isJsonObject(before["additionalProperties"])) {
      const entryAfter = after["additionalProperties"];
      this.compareSchemas(`${place}.*`, before["additionalProperties"], entryAfter, sender, pairs);
    }
    for (const kind of ["oneOf", "anyOf", "allOf"]) {
      this.compareAlternatives(place, before, after, kind, sender, pairs);
    }
  }

  private compareTypes(place: string, before: JsonObject, after: JsonObject, sender: Sender): void {
    const [typesBefore, typesAfter] = [before, after].map((schema) =>
      [schema["type"] ?? []].flat().map(String).sort(),
    ) as [string[], string[]];
    const isWider =
      typesAfter.length === 0 || typesBefore.every((type) => typesAfter.includes(type));
    const isSame = typesBefore.join() === typesAfter.join();
    // Without a type every value was accepted, so any type is narrower.
    const isAccepted = typesBefore.length === 0 ? isSame : isWider;
    const formatChanged = before["format"] !== after["format"];
    if (sender === "program" ? !isAccepted : !isSame) {
      const [from, to] = [typesBefore, typesAfter].map((types) => types.join(" or ") || "any");
      this.breaks.push(`${place}: the type changed from ${from} to ${to}`);
    } else if (formatChanged && !(sender === "program" && after["format"] === undefined)) {
      this.breaks.push(
        `${place}: the format changed from ${before["format"] ?? "none"} to ${after["format"] ?? "none"}`,
      );
    }
  }

  /** The values a field can have: its `enum`, or its `const` as the only one. */
  private listedValues(schema: JsonObject): unknown[] | null {
    if ("const" in schema) {
      return [schema["const"]];
    }
    return Array.isArray(schema["enum"]) ? schema["enum"] : null;
  }

  private compareValues(
    place: string,
    before: JsonObject,
    after: JsonObject,
    sender: Sender,
  ): void {
    const valuesBefore = this.listedValues(before);
    const valuesAfter = this.listedValues(after);
    if (valuesBefore === null) {
      if (valuesAfter !== null && sender === "program") {
        this.breaks.push(`${place}: only ${JSON.stringify(valuesAfter)} is accepted now`);
      }
    } else if (valuesAfter !== null || sender === "server") {
      for (const value of missingFrom(valuesBefore, valuesAfter ?? [])) {
        this.breaks.push(`${place}: the value ${value} is gone`);
      }
    }
    if (sender === "program" && "default" in before) {
      const [from, to] = [before, after].map((schema) => JSON.stringify(schema["default"]));
      if (from !== to) {
        this.breaks.push(`${place}: the default changed from ${from} to ${to ?? "none"}`);
      }
    }
  }

  private compareLimits(place: string, before: JsonObject, after: JsonObject): void {
    const compareLimit = (name: string, isNarrower: (from: number, to: number) => boolean) => {
      const [from, to] = [before[name], after[name]];
      if (typeof to === "number" && (typeof from !== "number" || isNarrower(from, to))) {
        this.breaks.push(`${place}: ${name} is ${to} now, which accepts less`);
      }
    };
    lowestLimits.forEach((name) => compareLimit(name, (from, to) => to > from));
    highestLimits.forEach((name) => compareLimit(name, (from, to) => to < from));
    if (after["pattern"] !== undefined && after["pattern"] !== before["pattern"]) {
      this.breaks.push(`${place}: the pattern of accepted values changed`);
    }
  }

  private compareFields(
    place: string,
    before: JsonObject,
    after: JsonObject,
    sender: Sender,
    comparedPairs: readonly string[],
  ): void {
    const fieldsAfter = objectIn(after, "properties");
    for (const [name, field] of Object.entries(objectIn(before, "properties"))) {
      if (!(name in fieldsAfter)) {
        this.breaks.push(`${place}: the field ${name} is gone`);
        continue;
      }
      this.compareSchemas(`${place}.${name}`, field, fieldsAfter[name], sender, comparedPairs);
    }
    const [requiredBefore, requiredAfter] = [listIn(before, "required"), listIn(after, "required")];
    if (sender === "program") {
      for (const name of missingFrom(requiredAfter, requiredBefore)) {
        this.breaks.push(`${place}: the field ${name} is newly required`);
      }
    } else {
      // A field that is gone is told above.
      const stillThere = requiredBefore.filter((name) => String(name) in fieldsAfter);
      for (const name of missingFrom(stillThere, requiredAfter)) {
        this.breaks.push(`${place}: the field ${name} is not always there any more`);
      }
    }
  }

  /** Whether one schema can stand for the other without a break. */
  private isKept(
    schemaBefore: unknown,
    schemaAfter: unknown,
    sender: Sender,
    comparedPairs: readonly string[],
  ): boolean {
    const comparison = new DescriptionComparison(this.before, this.after);
    comparison.compareSchemas("", schemaBefore, schemaAfter, sender, comparedPairs);
    return comparison.breaks.length === 0;
  }

  private compareAlternatives(
    place: string,
    before: JsonObject,
    after: JsonObject,
    kind: string,
    sender: Sender,
    comparedPairs: readonly string[],
  ): void {
    const alternativesBefore = listIn(before, kind);
    const alternativesAfter = listIn(after, kind);
    const isKept = (schemaBefore: unknown, schemaAfter: unknown) =>
      this.isKept(schemaBefore, schemaAfter, sender, comparedPairs);
    const notKept = alternativesBefore.filter(
      (schemaBefore) => !alternativesAfter.some((schemaAfter) => isKept(schemaBefore, schemaAfter)),
    );
    const added = alternativesAfter.filter(
      (schemaAfter) =>
        !alternativesBefore.some((schemaBefore) => isKept(schemaBefore, schemaAfter)),
    );
    // One of each is one that changed, so what changed in it says more than that it did.
    if (notKept.length === 1 && added.length === 1) {
      this.compareSchemas(place, notKept[0], added[0], sender, comparedPairs);
      return;
    }
    if (notKept.length > 0) {
      this.breaks.push(`${place}: ${notKept.length} of its ${kind} forms are gone`);
    }
    // One more form is another type to whoever reads an answer. Under `allOf` it is one more
    // condition on what a program sends, and only more of an answer.
    const addingBreaks = kind === "allOf" ? sender === "program" : sender === "server";
    const isNewForProgram = sender === "program" && alternativesBefore.length === 0;
    if (added.length > 0 && (addingBreaks || isNewForProgram)) {
      this.breaks.push(`${place}: ${added.length} new ${kind} forms`);
    }
  }
}

/** Each thing a program that was written for `before` can stumble over with `after`. */
export function descriptionBreaks(before: JsonObject, after: JsonObject): string[] {
  const comparison = new DescriptionComparison(before, after);
  comparison.comparePaths();
  return comparison.breaks;
}

export type StableDescription =
  NoStableRelease | { kind: "found"; tag: string; description: JsonObject };

/** The description of the last stable release of `remote`, read through the checkout in `folder`. */
export function readStableDescription(folder: string, remote: string): StableDescription {
  const release = fetchStableRelease(folder, remote);
  if (release.kind !== "found") {
    return release;
  }
  const description = JSON.parse(release.readFile(apiDescriptionFile)) as JsonObject;
  return { kind: "found", tag: release.tag, description };
}

if (import.meta.main) {
  const stable = readStableDescription(repositoryRoot, "origin");
  if (stable.kind === "no_stable_release") {
    console.log("There is no stable release yet, so there is nothing to compare with.");
    process.exit(0);
  }
  if (stable.kind === "no_answer") {
    const reason = stable.reason.trim().replaceAll("\n", " ");
    console.log(`::warning::The last stable release's API was not compared: ${reason}`);
    process.exit(0);
  }
  const description = JSON.parse(
    readFileSync(join(repositoryRoot, apiDescriptionFile), "utf8"),
  ) as JsonObject;
  const breaks = descriptionBreaks(stable.description, description);
  if (breaks.length > 0) {
    console.error(
      `${apiDescriptionFile} breaks what ${stable.tag} promised:\n${breaks.join("\n")}`,
    );
    process.exit(1);
  }
  console.log(`${apiDescriptionFile} keeps everything ${stable.tag} promised.`);
}
