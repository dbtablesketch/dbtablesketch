// The words of Connect an agent (MC-05.3), apart from `en.ts` since only the server build says them.
import type { AgentProgram } from "#lib/features/api-tokens/agent-setup-texts.ts";

export const connectAnAgentMessages = {
  heading: "Connect an agent",
  description:
    "An AI agent connects to this server through MCP with one of your tokens, and works with the diagrams of the token's place.",
  tokenStep:
    "Make a token with New token. With Read, the agent reads your diagrams. With Read and write, it also makes new ones and proposes changes, which a person applies.",
  /** What stands before and after the variable's name. */
  variableStep: {
    before: "On the computer the agent runs on, put the token into the environment variable",
    after: ". Then start the agent's program again, so it finds the token.",
  },
  fileStep: "Choose your program and put the text into its file.",
  programs: "Programs",
  projectFile: "For one project:",
  personalFile: "For all your projects:",
  existingFile:
    "If the file is there already, add the server to it. The text has only the variable's name, never the token.",
  programHints: {
    codex: "Codex reads the file of a project only when you have marked the project as trusted.",
    "grok-build": "Grok Build was called Cursor before, and its folder still is.",
  } as Partial<Record<AgentProgram, string>>,
  textLabel: (programName: string) => `Settings for ${programName}`,
  copy: "Copy",
  textCopy: {
    copied: "Settings copied",
    notCopied: "The settings were not copied",
    copyByHand: "This browser does not allow it here. Select the text and copy it by hand.",
  },
};
