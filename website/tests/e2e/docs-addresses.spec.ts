// The app's file of the user docs (NV-12) against the site beside it: the build has the file, and
// every page and heading it names is there to open.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { readUserDocs } from "../../../scripts/user-docs-file";
import { test } from "./checkout-site";

const websiteFolder = join(import.meta.dirname, "..", "..");
const userDocs = readUserDocs(join(websiteFolder, "..", "docs", "wiki"));

test("NV-12.1 the site's app has one file of the user docs, with every page", ({
  checkoutPath,
}) => {
  test.skip(process.env.SITE_URL !== undefined, "The live site's files are in no folder here.");
  const assetsFolder = join(
    websiteFolder,
    "out",
    checkoutPath.slice(basePath.length),
    "app/_app/immutable/assets",
  );
  const docsFiles = readdirSync(assetsFolder).filter((file) => file.startsWith("user-docs."));
  expect(docsFiles).toEqual([expect.stringMatching(/^user-docs\.generated\.[\w-]+\.json$/)]);
  expect(JSON.parse(readFileSync(join(assetsFolder, docsFiles[0] ?? ""), "utf8"))).toEqual(
    userDocs,
  );
});

test("NV-12.3 every page and heading in the file of the user docs is on the site", async ({
  request,
  checkoutPath,
}) => {
  const missingAddresses: string[] = [];
  for (const { address, sections } of userDocs.pages) {
    const response = await request.get(`${checkoutPath}/${address}`);
    if (!response.ok()) {
      missingAddresses.push(address);
      continue;
    }
    const pageText = await response.text();
    for (const { slug } of sections) {
      if (slug !== null && !pageText.includes(` id="${slug}"`)) {
        missingAddresses.push(`${address}#${slug}`);
      }
    }
  }
  expect(missingAddresses).toEqual([]);
});
