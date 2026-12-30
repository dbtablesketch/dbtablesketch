import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * What the shown release says of its API and of its agent's tools (WS-08.1): the text of each file
 * as the release has it, null for a file it does not carry. Each page depends on its own file
 * (WS-08.3).
 */
export type ReferenceTexts = {
  /** The release's version, or null while the site shows no release. */
  version: string | null;
  openApiText: string | null;
  mcpToolsText: string | null;
};

export const noReferenceTexts: ReferenceTexts = {
  version: null,
  openApiText: null,
  mcpToolsText: null,
};

export const referenceTextsFilePath = join("lib", "reference", "reference-files.generated.json");

/**
 * The files, read when the site is built from what `scripts/fetch-shown-release.ts` wrote and
 * checked; without any before the step ran.
 */
export function loadReferenceTexts(websiteFolder: string = process.cwd()): ReferenceTexts {
  const filePath = join(websiteFolder, referenceTextsFilePath);
  if (!existsSync(filePath)) {
    return noReferenceTexts;
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as ReferenceTexts;
}
