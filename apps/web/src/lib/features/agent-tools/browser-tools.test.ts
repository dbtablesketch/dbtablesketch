// The adapter to the browser's tools (MC-08.1, MC-08.6) with a stand-in for the published API; the
// real one is in tests/e2e/agent-tools-in-browser.spec.ts.
import { afterEach, describe, expect, test, vi } from "vitest";

import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { offerTool } from "./browser-tools.ts";

type RegisteredTool = {
  name: string;
  annotations: object;
  execute: (input: Record<string, unknown>, call?: { signal?: AbortSignal }) => Promise<string>;
};

function browserWithTools(refusal?: Error) {
  const registered: RegisteredTool[] = [];
  const registerTool = vi.fn<
    (tool: RegisteredTool, options: { signal: AbortSignal }) => Promise<void>
  >((tool) => {
    registered.push(tool);
    return refusal === undefined ? Promise.resolve() : Promise.reject(refusal);
  });
  vi.stubGlobal("document", { modelContext: { registerTool } });
  return { registered, registerTool };
}

const toolThat = (run: AgentTool["run"]): AgentTool => ({
  name: "say_hello",
  description: "Says hello.",
  inputSchema: { type: "object", properties: { name: { type: "string" } } },
  isReadOnly: true,
  answersWhatPeopleTyped: false,
  run,
});

/** Offers a tool that does `run`, and calls it as the browser does. */
async function offerAndCall(run: AgentTool["run"], call?: { signal?: AbortSignal }) {
  const { registered } = browserWithTools();
  const offered = new AbortController();
  await offerTool(toolThat(run), offered.signal);
  return { offered, callTool: () => registered[0]!.execute({ name: "Ada" }, call) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("offering a tool", () => {
  test("MC-08.1 the browser gets its name, text, schema and annotations, until the signal ends", async () => {
    const { registerTool } = browserWithTools();
    const offered = new AbortController();
    const tool = toolThat(() => Promise.resolve("Hello"));
    await offerTool(tool, offered.signal);
    expect(registerTool).toHaveBeenCalledOnce();
    expect(registerTool.mock.calls[0]).toEqual([
      {
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: { readOnlyHint: true, untrustedContentHint: false },
        execute: expect.any(Function) as unknown,
      },
      { signal: offered.signal },
    ]);
  });

  test("MC-08.6 a browser without the API is offered nothing, without an error", async () => {
    vi.stubGlobal("document", {});
    const tool = toolThat(() => Promise.resolve("Hello"));
    await expect(offerTool(tool, new AbortController().signal)).resolves.toBeUndefined();
  });

  test("a tool taken away before is not offered", async () => {
    const { registerTool } = browserWithTools();
    await offerTool(
      toolThat(() => Promise.resolve("Hello")),
      AbortSignal.abort(),
    );
    expect(registerTool).not.toHaveBeenCalled();
  });

  test("a browser that refuses the tool breaks nothing on the page", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    browserWithTools(new Error("Duplicate tool name"));
    const tool = toolThat(() => Promise.resolve("Hello"));
    await expect(offerTool(tool, new AbortController().signal)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("calling a tool", () => {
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
