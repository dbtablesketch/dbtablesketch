// Lets the browser tests give the page a tool of their own, to see tools come and go whatever the
// app offers. Only builds with the design preview have it, which the stable channel leaves out.
import type { AgentTool } from "./agent-tool.ts";

declare global {
  interface Window {
    extraAgentTools?: AgentTool[];
  }
}

/** The tests' tools, read when a page or a diagram opens. */
export const extraAgentTools = __HAS_DESIGN_PREVIEW__
  ? (): AgentTool[] => window.extraAgentTools ?? []
  : null;
