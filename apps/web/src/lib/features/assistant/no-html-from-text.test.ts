// No file of the assistant's panel makes HTML from a text (AI-01.8).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const assistantFolder = fileURLToPath(new URL(".", import.meta.url));
const waysToMakeHtml = /\{@html|innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment/;

test("AI-01.8 no {@html} and no innerHTML in the assistant's code", () => {
  const sourceFiles = readdirSync(assistantFolder, { recursive: true, encoding: "utf8" }).filter(
    (file) => /\.(?:svelte|ts)$/.test(file) && !file.endsWith(".test.ts"),
  );
  expect(sourceFiles).toContain("assistant-message.svelte");
  for (const file of sourceFiles) {
    expect(readFileSync(`${assistantFolder}/${file}`, "utf8"), file).not.toMatch(waysToMakeHtml);
  }
});
