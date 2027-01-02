// The browser's new names for a page's tools (MC-08, decision D35): `window.toolManager` takes the
// tools, and an agent reads them from a `ToolSource`. Playwright's Chromium (159) does not have them
// yet, so a stand-in plays the browser here, written after Chromium's definition files and the
// draft. Once Playwright has Chromium 162, the start argument `--enable-blink-features=WebMCPv2`
// takes its place: `browserStandIn` and `giveNewToolNames` go, and the steps below stay.
import { expect, type Page } from "@playwright/test";

type Annotations = { effectHint?: string; outputTrustHint?: string; audienceHint?: string };

/** What a page gives `registerTool`. */
type OfferedTool = {
  name: string;
  naturalLanguageProperties?: {
    title?: string;
    description: string;
    inputSchema: object;
    outputSchema: object;
    annotations?: Annotations;
  };
  signal?: AbortSignal;
  execute: (input: object, call: { signal: AbortSignal }) => Promise<unknown>;
};

/** A tool as an agent gets it. */
type ListedTool = {
  name: string;
  description: string;
  title: string;
  inputSchema: object | null;
  outputSchema: object | null;
  annotations: object | null;
  execute: (input?: object) => Promise<unknown>;
};

type AgentWindow = {
  ToolSource: new (source: Window) => EventTarget & { readonly tools: readonly ListedTool[] };
  /** The agent's own, made when a test first asks for the tools. */
  agentToolSource?: EventTarget & { readonly tools: readonly ListedTool[] };
  keptNewTool?: ListedTool;
};

/**
 * The browser's side. It runs in the page, so it uses nothing from this file. Left out is what the
 * app does not use: tools for other pages and origins, and an agent that ends its own call.
 */
function browserStandIn(): void {
  if (!window.isSecureContext) {
    return;
  }
  const hintValues: Record<string, string[]> = {
    effectHint: ["unknown", "none", "modifies", "consequential"],
    outputTrustHint: ["unknown", "trusted", "untrusted"],
    audienceHint: ["unknown", "user", "developer"],
  };
  const listedTools = new Map<string, ListedTool>();
  const updateToolSources = new Set<() => void>();
  // The browser works beside the page, so what it does is seen in a later task.
  const laterTask = () => new Promise<void>((resolve) => setTimeout(resolve));

  const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
  const invalidState = (reason: string) => new DOMException(reason, "InvalidStateError");

  function throughJson(value: object): object {
    const text = JSON.stringify(value) as string | undefined;
    const parsed: unknown = text === undefined ? undefined : JSON.parse(text);
    if (!isObject(parsed)) {
      throw new TypeError("The value is no object in JSON");
    }
    return parsed;
  }

  /** What the browser refuses because of the types in its definition, before it looks further. */
  function checkTypes(tool: OfferedTool): void {
    if (tool.name === undefined || typeof tool.execute !== "function") {
      throw new TypeError("A tool needs a name and execute");
    }
    const properties = tool.naturalLanguageProperties;
    if (properties === undefined) {
      return;
    }
    if (properties.description === undefined) {
      throw new TypeError("naturalLanguageProperties needs a description");
    }
    if (!isObject(properties.inputSchema) || !isObject(properties.outputSchema)) {
      throw new TypeError("naturalLanguageProperties needs an inputSchema and an outputSchema");
    }
    const annotations: Record<string, string | undefined> = { ...properties.annotations };
    for (const [hint, values] of Object.entries(hintValues)) {
      const value = annotations[hint];
      if (value !== undefined && !values.includes(value)) {
        throw new TypeError(`${value} is no value of ${hint}`);
      }
    }
  }

  function annotationsOf(annotations: Annotations | undefined): object | null {
    if (annotations === undefined) {
      return null;
    }
    const { effectHint = "unknown", outputTrustHint = "unknown" } = annotations;
    return { effectHint, outputTrustHint, audienceHint: annotations.audienceHint ?? "unknown" };
  }

  async function registerTool(tool: OfferedTool): Promise<void> {
    checkTypes(tool);
    const { name, naturalLanguageProperties: properties, signal } = tool;
    if (listedTools.has(name)) {
      throw invalidState(`The name ${name} is taken`);
    }
    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(name)) {
      throw invalidState(`${name} is no name for a tool`);
    }
    if (properties?.description === "") {
      throw invalidState("The description is empty");
    }
    const listedTool: ListedTool = {
      name,
      description: properties?.description ?? "",
      title: properties?.title ?? "",
      inputSchema: properties === undefined ? null : throughJson(properties.inputSchema),
      outputSchema: properties === undefined ? null : throughJson(properties.outputSchema),
      annotations: annotationsOf(properties?.annotations),
      execute: async (input = {}) => {
        const sentInput = throughJson(input);
        await laterTask();
        if (listedTools.get(name) !== listedTool) {
          throw new DOMException(`The page no longer has the tool ${name}`, "NotFoundError");
        }
        // A call that has begun goes on when its tool is taken away.
        const answer = await tool.execute(sentInput, { signal: new AbortController().signal });
        return JSON.parse(JSON.stringify(answer ?? null)) as unknown;
      },
    };
    signal?.throwIfAborted();
    listedTools.set(name, listedTool);
    const tellToolSources = async () => {
      await laterTask();
      for (const update of updateToolSources) {
        update();
      }
    };
    signal?.addEventListener("abort", () => {
      listedTools.delete(name);
      void tellToolSources();
    });
    await tellToolSources();
    signal?.throwIfAborted();
  }

  /** It has no tools when it is made: the first ones come in a later task, with `change`. */
  class ToolSource extends EventTarget {
    constructor(source: Window) {
      super();
      let tools: readonly ListedTool[] = Object.freeze([]);
      Object.defineProperty(this, "source", { value: source });
      Object.defineProperty(this, "tools", { get: () => tools });
      const update = () => {
        const current = [...listedTools.values()];
        const isSame =
          current.length === tools.length && current.every((tool, index) => tool === tools[index]);
        if (!isSame) {
          tools = Object.freeze(current);
          this.dispatchEvent(new Event("change"));
        }
      };
      updateToolSources.add(update);
      void laterTask().then(update);
    }
  }

  Object.defineProperty(window, "toolManager", { value: { registerTool }, configurable: true });
  Object.defineProperty(window, "ToolSource", { value: ToolSource, configurable: true });
}

/** Makes the browser one that has the new names, for every page that opens from now on. */
export const giveNewToolNames = (page: Page) => page.addInitScript(browserStandIn);

/** The tools an agent reads under the new names now, without what they run. */
const listedNewTools = (page: Page) =>
  page.evaluate(() => {
    const agentWindow = window as unknown as AgentWindow;
    agentWindow.agentToolSource ??= new agentWindow.ToolSource(window);
    return agentWindow.agentToolSource.tools.map(({ name, annotations }) => ({
      name,
      annotations,
    }));
  });

/** Waits until the page offers these tools and no other; the names are sorted. */
export const expectNewTools = (page: Page, names: string[]) =>
  expect
    .poll(async () => (await listedNewTools(page)).map((tool) => tool.name).sort())
    .toEqual(names);

/** What each tool tells about itself, by its name. */
export const newToolAnnotations = async (page: Page) =>
  Object.fromEntries(
    (await listedNewTools(page)).map(({ name, annotations }) => [name, annotations]),
  );

/** Calls a tool that `expectNewTools` has seen, as an agent does, and answers its text. */
export async function callNewTool(page: Page, name: string, input: object): Promise<string> {
  const answer = await page.evaluate(
    async ({ name, input }) => {
      const { agentToolSource } = window as unknown as AgentWindow;
      const tool = agentToolSource?.tools.find((listed) => listed.name === name);
      if (tool === undefined) {
        throw new Error(`The page has no tool ${name}`);
      }
      return tool.execute(input);
    },
    { name, input },
  );
  expect(typeof answer, name).toBe("string");
  return answer as string;
}

/** Remembers a tool as an agent that read the tools before would. */
export const keepNewTool = (page: Page, name: string) =>
  page.evaluate((name) => {
    const agentWindow = window as unknown as AgentWindow;
    agentWindow.keptNewTool = agentWindow.agentToolSource?.tools.find(
      (listed) => listed.name === name,
    );
    if (agentWindow.keptNewTool === undefined) {
      throw new Error(`The page has no tool ${name}`);
    }
  }, name);

/** Calls the kept tool: its answer, or the name of the browser's refusal. */
export const callKeptNewTool = (page: Page) =>
  page.evaluate(async () => {
    const { keptNewTool } = window as unknown as AgentWindow;
    try {
      return await keptNewTool!.execute({});
    } catch (error) {
      return (error as Error).name;
    }
  });
