// The one file that knows how a browser takes tools from a page (WebMCP, decision D35). The
// standard is a draft and its names have changed: Chrome 162 has `window.toolManager` for
// everybody, and `document.modelContext` is the older name, a trial from Chrome 149 to 166. When
// the names change, this file changes, and the condition in load-agent-tools.ts, which is in the
// first load.
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";

/** The part of `window.toolManager` that the app uses, as Chrome 162 has it. */
type ToolManager = {
  registerTool: (tool: {
    name: string;
    /** A tool without these is for other pages alone, and no agent sees it. */
    naturalLanguageProperties: {
      description: string;
      inputSchema: object;
      outputSchema: object;
      annotations: {
        effectHint: "none" | "modifies";
        outputTrustHint: "trusted" | "untrusted";
        audienceHint: "user";
      };
    };
    signal: AbortSignal;
    execute: (input: Record<string, unknown>, call: { signal: AbortSignal }) => Promise<string>;
  }) => Promise<void>;
};

/** The part of `document.modelContext` that the app uses, as Chrome 159 has it. */
type ModelContext = {
  registerTool: (
    tool: {
      name: string;
      description: string;
      inputSchema: object;
      annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
      execute: (input: Record<string, unknown>, call?: { signal?: AbortSignal }) => Promise<string>;
    },
    options: { signal: AbortSignal },
  ) => Promise<void>;
};

function offerToToolManager(
  toolManager: ToolManager,
  tool: AgentTool,
  offered: AbortSignal,
): Promise<void> {
  return toolManager.registerTool({
    name: tool.name,
    naturalLanguageProperties: {
      description: tool.description,
      inputSchema: tool.inputSchema,
      // Every tool answers in text, a refusal too.
      outputSchema: { type: "string" },
      annotations: {
        // "modifies" is a change that is easily undone: no tool saves or applies anything (MC-08.3).
        effectHint: tool.isReadOnly ? "none" : "modifies",
        outputTrustHint: tool.answersWhatPeopleTyped ? "untrusted" : "trusted",
        audienceHint: "user",
      },
    },
    signal: offered,
    execute: (input, call) => answerCall(tool, input, offered, call.signal),
  });
}

function offerToModelContext(
  modelContext: ModelContext,
  tool: AgentTool,
  offered: AbortSignal,
): Promise<void> {
  return modelContext.registerTool(
    {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: {
        readOnlyHint: tool.isReadOnly,
        untrustedContentHint: tool.answersWhatPeopleTyped,
      },
      execute: (input, call) => answerCall(tool, input, offered, call?.signal),
    },
    { signal: offered },
  );
}

/** Offers a tool to the browser's agent until `offered` is aborted. */
export async function offerTool(tool: AgentTool, offered: AbortSignal): Promise<void> {
  if (offered.aborted) {
    return;
  }
  const { toolManager } = window as { toolManager?: ToolManager };
  const { modelContext } = document as { modelContext?: ModelContext };
  try {
    // Chrome 162 to 166 can have both, and a tool must not be there twice.
    if (toolManager !== undefined) {
      await offerToToolManager(toolManager, tool, offered);
    } else if (modelContext !== undefined) {
      await offerToModelContext(modelContext, tool, offered);
    }
  } catch (error) {
    // Taken away before the browser had it is no failure. Anything else is for a developer: the
    // person at the page asked for nothing, and the page works without the tool.
    if (!offered.aborted) {
      console.warn(`The browser did not take the tool ${tool.name}.`, error);
    }
  }
}

/** Runs the tool. It never throws: the agent reads a code and what to do next instead. */
async function answerCall(
  tool: AgentTool,
  input: Record<string, unknown>,
  offered: AbortSignal,
  called: AbortSignal | undefined,
): Promise<string> {
  // A browser may still send a call that it took before the tool went away.
  if (offered.aborted) {
    return answerProblem("tool_gone", agentToolMessages.toolGone);
  }
  try {
    const signal = called === undefined ? offered : AbortSignal.any([offered, called]);
    return await tool.run(input, signal);
  } catch (error) {
    if (error instanceof AgentToolError) {
      return answerProblem(error.code, error.message);
    }
    if (offered.aborted) {
      return answerProblem("tool_gone", agentToolMessages.toolGone);
    }
    const reason = error instanceof Error ? error.message : String(error);
    return answerProblem("tool_failed", agentToolMessages.toolFailed(reason));
  }
}

const answerProblem = (code: string, message: string) => `${code}: ${message}`;
