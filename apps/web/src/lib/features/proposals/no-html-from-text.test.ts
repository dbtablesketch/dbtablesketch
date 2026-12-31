// No file of the Proposals panel makes HTML from a text (PR-02.4).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const proposalsFolder = fileURLToPath(new URL(".", import.meta.url));
const waysToMakeHtml = /\{@html|innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment/;

test("PR-02.4 no {@html} and no innerHTML in the code of the proposals", () => {
  const sourceFiles = readdirSync(proposalsFolder, { recursive: true, encoding: "utf8" }).filter(
    (file) => /\.(?:svelte|ts)$/.test(file) && !file.endsWith(".test.ts"),
  );
  expect(sourceFiles).toContain("proposal-head.svelte");
  for (const file of sourceFiles) {
    expect(readFileSync(`${proposalsFolder}/${file}`, "utf8"), file).not.toMatch(waysToMakeHtml);
  }
});
