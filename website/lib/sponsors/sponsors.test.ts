import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { sponsors } from "./sponsors";

const websiteFolder = join(import.meta.dir, "..", "..");

test("WS-02.1 every sponsor has an https address, and a logo that is there", () => {
  for (const { name, url, logoFileName } of sponsors) {
    expect(name.trim(), url).not.toBe("");
    expect(url).toMatch(/^https:\/\/\S+$/);
    if (logoFileName !== undefined) {
      expect(existsSync(join(websiteFolder, "public", "sponsors", logoFileName)), name).toBe(true);
    }
  }
});

test("WS-02.1 the README names the sponsors that the website names", () => {
  const readme = readFileSync(join(websiteFolder, "..", "README.md"), "utf8");
  const section = readme.slice(readme.indexOf("\n## Sponsors\n"));
  expect(section).toContain("https://dbtablesketch.com/sponsor/");
  for (const { name, url } of sponsors) {
    expect(section, name).toContain(name);
    expect(section, name).toContain(url);
  }
});
