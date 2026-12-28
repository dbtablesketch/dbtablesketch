// No file of the discussions makes HTML from a text (DS-10.3).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const discussionsFolder = fileURLToPath(new URL(".", import.meta.url));
const waysToMakeHtml = /\{@html|innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment/;

test("DS-10.3 no {@html} and no innerHTML in the discussions code", () => {
  const sourceFiles = readdirSync(discussionsFolder, { recursive: true, encoding: "utf8" }).filter(
    (file) =>
      /\.(?:svelte|ts)$/.test(file) &&
      !file.endsWith(".test.ts") &&
      // The attack texts say `{@html}` themselves.
      !file.endsWith("attack-texts.ts"),
  );
  expect(sourceFiles).toContain("message-text/message-text.svelte");
  for (const file of sourceFiles) {
    expect(readFileSync(`${discussionsFolder}/${file}`, "utf8"), file).not.toMatch(waysToMakeHtml);
  }
});
