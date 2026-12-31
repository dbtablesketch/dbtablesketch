import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { contentRoot, wikiFolder } from "./content-root";
import { loadSchemaPatchContract } from "./schema-patch/load-schema-patch-contract";

describe("the checkout the content comes from", () => {
  const namedBefore = process.env.SITE_CONTENT_ROOT;
  let checkoutFolder = "";

  beforeEach(() => {
    checkoutFolder = mkdtempSync(join(tmpdir(), "content-root-"));
    delete process.env.SITE_CONTENT_ROOT;
  });

  afterEach(() => {
    rmSync(checkoutFolder, { recursive: true, force: true });
    if (namedBefore === undefined) {
      delete process.env.SITE_CONTENT_ROOT;
    } else {
      process.env.SITE_CONTENT_ROOT = namedBefore;
    }
  });

  test("WS-04.1 without the setting it is the checkout the website is in", () => {
    expect(contentRoot("/checkout/website")).toBe("/checkout");
    expect(wikiFolder("/checkout/website")).toBe("/checkout/docs/wiki");
  });

  test("WS-04.1 the setting names another checkout, and the content is read from there", () => {
    const protocolFolder = join(checkoutFolder, "packages", "core-protocol");
    mkdirSync(protocolFolder, { recursive: true });
    writeFileSync(join(protocolFolder, "schema-patch-contract.json"), "{}");
    process.env.SITE_CONTENT_ROOT = checkoutFolder;
    expect(contentRoot("/checkout/website")).toBe(checkoutFolder);
    expect(wikiFolder("/checkout/website")).toBe(join(checkoutFolder, "docs", "wiki"));
    expect(new TextDecoder().decode(loadSchemaPatchContract())).toBe("{}");
  });
});
