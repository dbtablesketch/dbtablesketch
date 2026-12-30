import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  dialectNames,
  driverOfDialect,
  encodingRules,
  exampleDbml,
  exampleKeyOfSeveralColumns,
  exampleText,
  writeLink,
  writtenLinkKinds,
} from "@dbtablesketch/core-protocol/link-prompts";

import { GET } from "@/app/agents.md/route";
import { repositoryUrl } from "@/lib/community-links";

import { referencePagesOf } from "../reference/reference-pages";
import { buildAgentsText } from "./agents-text";
import { exampleSchemaFile } from "./example-schema-file";

const siteAddress = "https://example.com/dbtablesketch";
const appAddress = `${siteAddress}/app/`;
const agentsText = buildAgentsText(siteAddress, []);
const textWithPages = (openApiText: string | null, mcpToolsText: string | null) =>
  buildAgentsText(siteAddress, referencePagesOf({ version: "0.5.0", openApiText, mcpToolsText }));
const lines = agentsText.split("\n");

const repositoryFolder = join(import.meta.dir, "..", "..", "..");
const repositoryName = new URL(repositoryUrl).pathname;

/** Every address in a text, also one that is encoded in another. */
const addressesIn = (text: string): string[] =>
  text.match(/\w+:\/\/[^\s<>"`)]+/g)?.map((address) => address.replace(/[.,]$/, "")) ?? [];

test("AL-02.1 the route answers the file as Markdown", async () => {
  const response = GET();
  expect(response.headers.get("Content-Type")).toStartWith("text/markdown");
  expect(await response.text()).toStartWith("# DBTableSketch for agents\n");
});

test("AL-02.1 it is short, and says how long a link may be and where the contract is", () => {
  expect(agentsText.length).toBeLessThanOrEqual(10_000);
  expect(agentsText).toContain("at most 64,000 characters");
  expect(agentsText).toContain(`<${siteAddress}/schema-patch-contract.json>`);
});

test("AL-02.1 AL-02.4 it has the five databases with the app's own `driver` values", () => {
  const listed = lines.flatMap((line) => {
    const [, name = "", driver = ""] = /^- ([^:`]+): `(\w+)`$/.exec(line) ?? [];
    return driver === "" ? [] : [[name, driver]];
  });
  const known = Object.entries(driverOfDialect).map(([dialect, driver]) => [
    dialectNames[dialect as keyof typeof dialectNames],
    driver,
  ]);
  expect(listed).toEqual(known);
  expect(listed).toHaveLength(5);
});

test("AL-02.1 AL-02.4 it has each kind of link, with the prompts' rules and examples", () => {
  const texts = {
    ddl: exampleText("ddl", "postgresql"),
    dbml: exampleDbml,
    gh: `${repositoryUrl}/blob/develop/${exampleSchemaFile}`,
    patch: exampleText("patch", "postgresql"),
  };
  for (const kind of writtenLinkKinds) {
    expect(agentsText).toContain(`: \`#${kind}=\`\n`);
    expect(agentsText).toContain(`\n${texts[kind]}\n`);
    expect(lines).toContain(writeLink(kind, "postgresql", appAddress, texts[kind]));
  }
  expect(agentsText).toContain(encodingRules().join("\n"));
});

test("AL-02.1 AL-02.4 it says how a primary key of several columns is written", () => {
  expect(agentsText).toContain(`\`${JSON.stringify([exampleKeyOfSeveralColumns])}\``);
});

test("AL-02.1 the file its GitHub link opens is in the repository", () => {
  expect(existsSync(join(repositoryFolder, exampleSchemaFile))).toBe(true);
  expect(readFileSync(join(repositoryFolder, exampleSchemaFile), "utf8")).toContain("CREATE TABLE");
});

test("AL-02.4 it has no address but the site's, the repository's and the example server's", () => {
  const encodedTexts = lines.flatMap((line) => line.split(/#\w+=/).slice(1));
  const addresses = [agentsText, ...encodedTexts.map(decodedOrPlain)].flatMap(addressesIn);
  expect(addresses.length).toBeGreaterThan(8);
  for (const address of addresses) {
    const { origin, pathname } = new URL(address);
    const isAllowed =
      (origin === "https://example.com" && pathname.startsWith("/dbtablesketch/")) ||
      (origin === "https://github.com" && `${pathname}/`.startsWith(`${repositoryName}/`)) ||
      address === "https://your-server.example/";
    expect(isAllowed, address).toBe(true);
  }
});

test("AL-02.4 it has no shell command and no token", () => {
  expect(agentsText).not.toMatch(/\b(curl|wget|npx|npm|bunx?|docker|sudo|bash|git clone)\b/i);
  expect(agentsText).not.toMatch(/^\s*\$ |```(sh|bash|shell|console)/m);
  expect(agentsText).not.toMatch(/\b(token|bearer|authorization|password|secret)/i);
});

test("AL-02.2 without their reference pages it has no word on the API or MCP, and names no AI product", () => {
  expect(agentsText).not.toMatch(/\b(api|mcp)\b/i);
  expect(agentsText).not.toMatch(
    /\b(chatgpt|openai|gpt|claude|anthropic|gemini|copilot|cursor|mistral|llama|deepseek|grok|perplexity)\b/i,
  );
  expect(agentsText).not.toMatch(/undefined|\[object|\u2014/);
});

test("AL-02.2 it has a part on the API and one on MCP, each only with its reference page", () => {
  const both = textWithPages("{}", "{}");
  for (const { heading, server, page } of [
    {
      heading: "## The REST API of a server",
      server: "https://your-server.example/v1",
      page: "/api/",
    },
    { heading: "## The MCP server", server: "https://your-server.example/mcp", page: "/mcp/" },
  ]) {
    const part = both.split(`${heading}\n`)[1]?.split("\n## ")[0] ?? "";
    expect(part).toContain("Somebody's own server");
    expect(part).toContain(`\`${server}\`, never this site`);
    expect(part).toContain("`Authorization: Bearer <token>`");
    expect(part).toContain(`<${siteAddress}${page}>`);
  }
  expect(both).not.toContain("dbts_pat_");
  expect(both).not.toMatch(/\b(curl|wget|npx|npm|bunx?|docker|sudo|bash|git clone)\b/i);

  expect(textWithPages("{}", null)).toContain("## The REST API of a server");
  expect(textWithPages("{}", null)).not.toMatch(/\bmcp\b/i);
  expect(textWithPages(null, "{}")).toContain("## The MCP server");
  expect(textWithPages(null, "{}")).not.toMatch(/\bapi\b/i);
  expect(textWithPages(null, null)).toBe(agentsText);
});

test("AL-02.1 AL-02.2 with both parts it still has at most 10,000 characters", () => {
  const publishedText = buildAgentsText(
    "https://shibbir.me/dbtablesketch",
    referencePagesOf({ version: "0.5.0", openApiText: "{}", mcpToolsText: "{}" }),
  );
  expect(publishedText.length).toBeLessThanOrEqual(10_000);
});

/** The decoded text of a link; the line that only shows where the text goes is no link. */
function decodedOrPlain(encodedText: string): string {
  try {
    return decodeURIComponent(encodedText);
  } catch {
    return encodedText;
  }
}
