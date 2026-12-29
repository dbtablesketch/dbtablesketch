// What the core writes for an agent (MC-08.2): the text of the server's own doors, from the one
// place that has it, the options of Markdown for AI (09-core-interface.md, Export).
import { CoreRequestError } from "#lib/core";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { AgentToolError } from "./agent-tool.ts";
import { toolGone } from "./open-schema.ts";

/** The part of the editor's core session that the reading tools use: it changes nothing. */
export type DiagramReader = Pick<CoreSession, "exportFile">;

/** The open diagram as it is on the screen, or what the options ask for instead. */
export async function readForAgent(
  reader: DiagramReader,
  options: Record<string, unknown>,
  signal: AbortSignal,
): Promise<string> {
  try {
    const { bytes } = await reader.exportFile("markdown_ai", "all", options);
    // Another diagram may be on the screen by now.
    if (signal.aborted) {
      throw toolGone();
    }
    return new TextDecoder().decode(bytes);
  } catch (error) {
    if (error instanceof CoreRequestError && error.code === "invalid_request") {
      throw new AgentToolError("wrong_input", error.message);
    }
    throw error;
  }
}
