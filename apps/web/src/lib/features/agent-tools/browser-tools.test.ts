// The adapter to the browser's tools (MC-08.1, MC-08.6, MC-08.8) with a stand-in for each of the two
// APIs a browser can have; the real older one is in tests/e2e/agent-tools-in-browser.spec.ts.
import { afterEach, describe, expect, test, vi } from "vitest";

import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { offerTool } from "./browser-tools.ts";

type RegisteredTool = {
  name: string;
  signal?: AbortSignal;
  execute: (input: Record<string, unknown>, call: { signal: AbortSignal }) => Promise<string>;
};

/** One browser's `registerTool`, which takes every tool or refuses each with `refusal`. */
const registerToolStandIn = (refusal?: Error) =>
  vi.fn<(tool: RegisteredTool, options?: { signal: AbortSignal }) => Promise<void>>(() =>
    refusal === undefined ? Promise.resolve() : Promise.reject(refusal),
  );

type RegisterTool = ReturnType<typeof registerToolStandIn>;

function stubBrowser(has: { toolManager?: RegisterTool; modelContext?: RegisterTool }) {
  const { toolManager, modelContext } = has;
  vi.stubGlobal(
    "window",
    toolManager === undefined ? {} : { toolManager: { registerTool: toolManager } },
  );
  vi.stubGlobal(
    "document",
    modelContext === undefined ? {} : { modelContext: { registerTool: modelContext } },
  );
}

const browsers = [
  { api: "window.toolManager", stub: (toolManager: RegisterTool) => stubBrowser({ toolManager }) },
  {
    api: "document.modelContext",
    stub: (modelContext: RegisterTool) => stubBrowser({ modelContext }),
  },
];

const toolThat = (run: AgentTool["run"]): AgentTool => ({
  name: "say_hello",
  description: "Says hello.",
  inputSchema: { type: "object", properties: { name: { type: "string" } } },
  isReadOnly: true,
  answersWhatPeopleTyped: false,
  run,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("offering a tool", () => {
  test("MC-08.1 window.toolManager gets one argument, with its text and schemas for the agent", async () => {
    const registerTool = registerToolStandIn();
    stubBrowser({ toolManager: registerTool });
    const offered = new AbortController();
    const tool = toolThat(() => Promise.resolve("Hello"));
    await offerTool(tool, offered.signal);
    expect(registerTool.mock.calls).toEqual([
      [
        {
          name: tool.name,
          naturalLanguageProperties: {
            description: tool.description,
            inputSchema: tool.inputSchema,
            outputSchema: { type: "string" },
            annotations: { effectHint: "none", outputTrustHint: "trusted", audienceHint: "user" },
          },
          signal: offered.signal,
          execute: expect.any(Function) as unknown,
        },
      ],
    ]);
    // To toEqual, two signals that have not ended are the same.
    expect(registerTool.mock.calls[0]![0].signal).toBe(offered.signal);
  });

  test("MC-08.1 document.modelContext gets its name, text, schema and annotations, until the signal ends", async () => {
    const registerTool = registerToolStandIn();
    stubBrowser({ modelContext: registerTool });
    const offered = new AbortController();
    const tool = toolThat(() => Promise.resolve("Hello"));
    await offerTool(tool, offered.signal);
    expect(registerTool.mock.calls).toEqual([
      [
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: true, untrustedContentHint: false },
          execute: expect.any(Function) as unknown,
        },
        { signal: offered.signal },
      ],
    ]);
  });

  test("MC-08.8 a tool that does more than read, or answers what people typed, says so", async () => {
    const tool = {
      ...toolThat(() => Promise.resolve("Hello")),
      isReadOnly: false,
      answersWhatPeopleTyped: true,
    };
    const toolManager = registerToolStandIn();
    stubBrowser({ toolManager });
    await offerTool(tool, new AbortController().signal);
    expect(toolManager.mock.calls[0]![0]).toMatchObject({
      naturalLanguageProperties: {
        annotations: { effectHint: "modifies", outputTrustHint: "untrusted", audienceHint: "user" },
      },
    });

    const modelContext = registerToolStandIn();
    stubBrowser({ modelContext });
    await offerTool(tool, new AbortController().signal);
    expect(modelContext.mock.calls[0]![0]).toMatchObject({
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    });
  });

  test("MC-08.1 a browser with both gets the tool once, under the new name", async () => {
    const toolManager = registerToolStandIn();
    const modelContext = registerToolStandIn();
    stubBrowser({ toolManager, modelContext });
    await offerTool(
      toolThat(() => Promise.resolve("Hello")),
      new AbortController().signal,
    );
    expect(toolManager).toHaveBeenCalledOnce();
    expect(modelContext).not.toHaveBeenCalled();
  });

  test("MC-08.6 a browser with neither is offered nothing, without an error or a message", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stubBrowser({});
    const tool = toolThat(() => Promise.resolve("Hello"));
    await expect(offerTool(tool, new AbortController().signal)).resolves.toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe.each(browsers)("offering a tool to $api", ({ stub }) => {
  test("a tool taken away before is not offered", async () => {
    const registerTool = registerToolStandIn();
    stub(registerTool);
    await offerTool(
      toolThat(() => Promise.resolve("Hello")),
      AbortSignal.abort(),
    );
    expect(registerTool).not.toHaveBeenCalled();
  });

  test("a browser that refuses the tool breaks nothing on the page", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stub(registerToolStandIn(new Error("Duplicate tool name")));
    const tool = toolThat(() => Promise.resolve("Hello"));
    await expect(offerTool(tool, new AbortController().signal)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  test("a tool taken away while the browser takes it is no failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const offered = new AbortController();
    const registerTool = registerToolStandIn();
    registerTool.mockImplementation(() => {
      offered.abort();
      return Promise.reject(offered.signal.reason as Error);
    });
    stub(registerTool);
    await offerTool(
      toolThat(() => Promise.resolve("Hello")),
      offered.signal,
    );
    expect(registerTool).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe.each(browsers)("calling a tool of $api", ({ stub }) => {
  /** Offers a tool that does `run`, and calls it as the browser does. */
  async function offerAndCall(
    run: AgentTool["run"],
    call = { signal: new AbortController().signal },
  ) {
    const registerTool = registerToolStandIn();
    stub(registerTool);
    const offered = new AbortController();
    await offerTool(toolThat(run), offered.signal);
    const registeredTool = registerTool.mock.calls[0]![0];
    return { offered, callTool: () => registeredTool.execute({ name: "Ada" }, call) };
  }

  test("answers the tool's text for the input", async () => {
    const { callTool } = await offerAndCall((input) => Promise.resolve(`Hello ${input.name}`));
    expect(await callTool()).toBe("Hello Ada");
  });

  test("MC-08.1 a call after the tool was taken away is refused and runs nothing", async () => {
    const run = vi.fn(() => Promise.resolve("Hello"));
    const { offered, callTool } = await offerAndCall(run);
    offered.abort();
    expect(await callTool()).toBe(`tool_gone: ${agentToolMessages.toolGone}`);
    expect(run).not.toHaveBeenCalled();
  });

  test("a refusal of the tool is answered with its code and what to do next", async () => {
    const { callTool } = await offerAndCall(() =>
      Promise.reject(new AgentToolError("invalid_input", "Send a name.")),
    );
    expect(await callTool()).toBe("invalid_input: Send a name.");
  });

  test("any other error is answered too, also one thrown at once", async () => {
    const { callTool } = await offerAndCall(() => {
      throw new Error("No memory.");
    });
    expect(await callTool()).toBe(`tool_failed: ${agentToolMessages.toolFailed("No memory.")}`);
  });

  test("the tool's signal ends when the call is cancelled and when the tool is taken away", async () => {
    const signals: AbortSignal[] = [];
    const cancelled = new AbortController();
    const { offered, callTool } = await offerAndCall(
      (_input, signal) => {
        signals.push(signal);
        return Promise.resolve("Hello");
      },
      { signal: cancelled.signal },
    );
    await callTool();
    expect(signals[0]!.aborted).toBe(false);
    cancelled.abort();
    expect(signals[0]!.aborted).toBe(true);

    const { offered: otherOffered, callTool: callOther } = await offerAndCall((_input, signal) => {
      otherOffered.abort();
      signal.throwIfAborted();
      return Promise.resolve("Hello");
    });
    expect(await callOther()).toBe(`tool_gone: ${agentToolMessages.toolGone}`);
    expect(offered.signal.aborted).toBe(false);
  });
});
