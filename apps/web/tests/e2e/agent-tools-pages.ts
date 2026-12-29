// Steps for the tools an agent in the browser gets (MC-08): the browser's own API plays the agent.
// Chromium has it behind a start argument, which `test.use({ launchOptions: browserWithTools })`
// gives a spec file; without that the browser is one that has no such tools.
import { expect, type Page } from "@playwright/test";

export const browserWithTools = { args: ["--enable-blink-features=WebMCP"] };

/** A tool as `getTools` answers it, and the part of the API the tests call. */
type ListedTool = { name: string };
type ModelContext = {
  getTools: () => Promise<ListedTool[]>;
  executeTool: (tool: ListedTool, input: object) => Promise<string | null>;
};

declare global {
  interface Window {
    /** How often the tests' own tool ran. */
    helloCount?: number;
    keptTool?: ListedTool;
  }
}

export const testToolName = "say_hello";

/** The tools every open diagram offers, also one that nobody may change. */
export const readingToolNames = ["get_dialect_rules", "get_schema"];

/** Gives every page the tests' own tool (agent-tools-hook.ts), beside those of the app. */
export async function giveTestTool(page: Page): Promise<void> {
  await page.addInitScript((name) => {
    window.helloCount = 0;
    window.extraAgentTools = [
      {
        name,
        description: "Says hello to somebody.",
        inputSchema: { type: "object", properties: { name: { type: "string" } } },
        isReadOnly: true,
        answersWhatPeopleTyped: false,
        run: (input) => {
          window.helloCount = (window.helloCount ?? 0) + 1;
          return Promise.resolve(`Hello ${String(input.name)}`);
        },
      },
    ];
  }, testToolName);
}

/** Leaves the tests' tool out of the pages and diagrams that open from now on. */
export const stopGivingTestTool = (page: Page) =>
  page.evaluate(() => {
    window.extraAgentTools = [];
  });

export const hasBrowserTools = (page: Page) => page.evaluate(() => "modelContext" in document);

/** The names of the page's tools, sorted. */
export const listedToolNames = (page: Page) =>
  page.evaluate(async () => {
    const { modelContext } = document as unknown as { modelContext: ModelContext };
    return (await modelContext.getTools()).map((tool) => tool.name).sort();
  });

/** Waits until the page offers a tool, since tools are loaded after the page. */
export const expectTool = (page: Page, name: string) =>
  expect.poll(() => listedToolNames(page)).toContain(name);
export const expectNoTool = (page: Page, name: string) =>
  expect.poll(() => listedToolNames(page)).not.toContain(name);

/** Calls a tool as an agent does, and answers its text. */
export const callTool = (page: Page, name: string, input: object) =>
  page.evaluate(
    async ({ name, input }) => {
      const { modelContext } = document as unknown as { modelContext: ModelContext };
      const tool = (await modelContext.getTools()).find((listed) => listed.name === name);
      if (tool === undefined) {
        throw new Error(`The page has no tool ${name}`);
      }
      return modelContext.executeTool(tool, input);
    },
    { name, input },
  );

/** What people typed, from an answer that has it between two marks (MC-07.5). */
export function textBetweenMarks(answer: string | null): string {
  const found = /^<<<data (\w+)>>>\n([\s\S]*)\n<<<end of data \1>>>$/m.exec(answer ?? "");
  expect(found, answer ?? "no answer").not.toBeNull();
  return `${found?.[2]}\n`;
}

/** The id that a line of `get_schema`'s second part has for an object. */
export function idOf(schemaText: string, object: string): string {
  const line = schemaText.split("\n").find((text) => text.startsWith(`- ${object}: `));
  expect(line, object).toBeDefined();
  return line!.slice(`- ${object}: `.length).replaceAll("`", "");
}

/** Remembers a tool as an agent that listed the tools before would. */
export const keepTool = (page: Page, name: string) =>
  page.evaluate(async (name) => {
    const { modelContext } = document as unknown as { modelContext: ModelContext };
    window.keptTool = (await modelContext.getTools()).find((listed) => listed.name === name);
  }, name);

/** Calls the kept tool: its answer, or "refused by the browser", which knows it is gone. */
export const callKeptTool = (page: Page, input: object) =>
  page.evaluate(async (input) => {
    const { modelContext } = document as unknown as { modelContext: ModelContext };
    try {
      return await modelContext.executeTool(window.keptTool!, input);
    } catch {
      return "refused by the browser";
    }
  }, input);

export const helloCount = (page: Page) => page.evaluate(() => window.helloCount);

/** A code that only the tools' own code has, so a script with it is that code. */
const toolCodeMarker = "tool_gone";

/** Follows the scripts a page loads; answers those that hold the tools' code. */
export function followToolCode(page: Page): () => Promise<string[]> {
  const scriptAddresses = new Set<string>();
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith(".js")) {
      scriptAddresses.add(request.url());
    }
  });
  return async () => {
    expect(scriptAddresses.size).toBeGreaterThan(0);
    const found: string[] = [];
    for (const address of scriptAddresses) {
      const text = await page.evaluate(async (script) => (await fetch(script)).text(), address);
      if (text.includes(toolCodeMarker)) {
        found.push(address);
      }
    }
    return found;
  };
}

/** Everything the page loads ahead is there (app-prefetch.ts). */
export const whenPrefetched = (page: Page) =>
  expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true", {
    timeout: 30_000,
  });
