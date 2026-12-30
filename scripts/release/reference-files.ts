// The files that say what a release's API and tools are (WS-08.1): the server's own descriptions,
// byte for byte, under the names they have as assets of a release. The release workflow copies them
// from the tag's checkout and checks them after the upload (`release-assets.ts manifest` and
// `verify`), and the website makes its reference pages from them.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { httpMethods, isJsonObject, objectIn } from "../ci/openapi-description";

const repositoryRoot = join(import.meta.dir, "..", "..");

export const openApiFileName = "openapi-v1.json";
export const mcpToolsFileName = "mcp-tools.json";

export type ReferenceFileName = typeof openApiFileName | typeof mcpToolsFileName;

export type ReferenceFile = {
  /** The asset's name in a release. */
  fileName: ReferenceFileName;
  /** Where the server has it, relative to the repository's root. */
  sourcePath: string;
};

export const referenceFiles: readonly ReferenceFile[] = [
  { fileName: openApiFileName, sourcePath: "crates/dbtablesketch-server/openapi/v1.json" },
  { fileName: mcpToolsFileName, sourcePath: "crates/dbtablesketch-server/mcp/tools.json" },
];

function openApiProblem(document: unknown): string | null {
  if (!isJsonObject(document) || !/^3\.\d+\.\d+$/.test(String(document.openapi))) {
    return "is not an OpenAPI 3 description";
  }
  const paths = Object.entries(objectIn(document, "paths"));
  if (paths.length === 0) {
    return "describes no route";
  }
  for (const [path, pathItem] of paths) {
    const hasRoute =
      isJsonObject(pathItem) && httpMethods.some((method) => isJsonObject(pathItem[method]));
    if (!path.startsWith("/") || !hasRoute) {
      return `has no route at the path "${path}"`;
    }
  }
  return null;
}

function mcpToolsProblem(document: unknown): string | null {
  if (!isJsonObject(document) || !Array.isArray(document.tools)) {
    return "is not a list of tools";
  }
  if (document.tools.length === 0) {
    return "describes no tool";
  }
  const tools: unknown[] = document.tools;
  for (const [index, tool] of tools.entries()) {
    const isTool =
      isJsonObject(tool) &&
      ["name", "title", "description", "scope"].every(
        (field) => typeof tool[field] === "string" && tool[field] !== "",
      ) &&
      isJsonObject(tool.inputSchema) &&
      Array.isArray(tool.errorCodes) &&
      tool.errorCodes.every((code) => typeof code === "string");
    if (!isTool) {
      return `has no whole tool at place ${index + 1}`;
    }
  }
  return null;
}

/** Why a text is not the file its name says, in a sentence that names it, or null when it is. */
export function referenceFileProblem(fileName: ReferenceFileName, text: string): string | null {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    return `${fileName} is not JSON: ${error instanceof Error ? error.message : String(error)}`;
  }
  const problem =
    fileName === openApiFileName ? openApiProblem(document) : mcpToolsProblem(document);
  return problem === null ? null : `${fileName} ${problem}`;
}

/** Copies both files into a release's folder, unchanged; throws when one is not what it should be. */
export function copyReferenceFiles(folder: string, sourceRoot: string = repositoryRoot): void {
  mkdirSync(folder, { recursive: true });
  for (const { fileName, sourcePath } of referenceFiles) {
    const sourceFile = join(sourceRoot, sourcePath);
    const problem = referenceFileProblem(fileName, readFileSync(sourceFile, "utf8"));
    if (problem !== null) {
      throw new Error(`${problem} (${sourcePath})`);
    }
    copyFileSync(sourceFile, join(folder, fileName));
  }
}

/** Which of the files a downloaded release lacks, or has with other bytes than the checkout. */
export function referenceFolderProblems(
  folder: string,
  sourceRoot: string = repositoryRoot,
): string[] {
  return referenceFiles.flatMap(({ fileName, sourcePath }) => {
    const filePath = join(folder, fileName);
    if (!existsSync(filePath)) {
      return [`${fileName} is not in the release`];
    }
    return readFileSync(filePath).equals(readFileSync(join(sourceRoot, sourcePath)))
      ? []
      : [`${fileName} differs from ${sourcePath} of the release's commit`];
  });
}
