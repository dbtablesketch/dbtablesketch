// The link that opens an example in the app as a diagram of one's own, with its layout, groups and
// notes: a snapshot link (docs/wiki/sharing/snapshot-links.md) of the template's own file. Made
// while the site is built, so this is for server components and tests alone.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

import { contentRoot } from "../content-root";
import type { ExampleId } from "./example-ids";
import { templateFilePath } from "./template-file";

/**
 * The template as the app beside this page has it. The stable site's app is built from its tag,
 * which may not read a file of a newer format, so the tag's own template goes into the link.
 */
function templateText(id: ExampleId, websiteFolder: string): string {
  const contentFile = templateFilePath(contentRoot(websiteFolder), id);
  const file = existsSync(contentFile)
    ? contentFile
    : templateFilePath(join(websiteFolder, ".."), id);
  return readFileSync(file, "utf8");
}

/** The file without its line breaks and indents, packed as snapshot-link.ts in the app unpacks it. */
export function exampleAppLink(
  appUrl: string,
  id: ExampleId,
  websiteFolder: string = process.cwd(),
): string {
  const document = JSON.stringify(JSON.parse(templateText(id, websiteFolder)));
  return `${appUrl}#snapshot=${deflateRawSync(document, { level: 9 }).toString("base64url")}`;
}
