import { expect, test } from "bun:test";

import { withWholeAddresses } from "./whole-addresses";

const siteAddress = "https://diagrams.example.com";
const inImportPage = (markdown: string) =>
  withWholeAddresses(markdown, "editor/import.md", siteAddress);

test("a link to a docs page gets the page's address on the site, with its heading", () => {
  expect(inImportPage("[a](./export.md) [b](../getting-started.md#run-your-own-server)")).toBe(
    `[a](${siteAddress}/docs/editor/export/) [b](${siteAddress}/docs/getting-started/#run-your-own-server)`,
  );
  expect(inImportPage("[start](../index.md)")).toBe(`[start](${siteAddress}/docs/)`);
  expect(inImportPage("[here](#from-sql)")).toBe(
    `[here](${siteAddress}/docs/editor/import/#from-sql)`,
  );
});

test("links out of the docs lead where the docs page leads", () => {
  expect(inImportPage("[app](/app/) [log](../../../CHANGELOG.md)")).toBe(
    `[app](${siteAddress}/app/) [log](${siteAddress}/changelog/)`,
  );
  expect(inImportPage("[license](../../../LICENSE)")).toMatch(
    /^\[license\]\(https:\/\/github\.com\/[^)]+\/blob\/[^/]+\/LICENSE\)$/,
  );
  expect(inImportPage("[other](https://example.com/a.md)")).toBe(
    "[other](https://example.com/a.md)",
  );
});

test("a code block stays as it is, and the links around it do not", () => {
  const codeBlock = "```md\n[a](./export.md)\n```";
  expect(inImportPage(`[a](./export.md)\n\n${codeBlock}\n\n[a](./export.md)`)).toBe(
    `[a](${siteAddress}/docs/editor/export/)\n\n${codeBlock}\n\n[a](${siteAddress}/docs/editor/export/)`,
  );
});
