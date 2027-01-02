// The settings that connect an agent's program to a server's `/mcp` (MC-05.3): one text for each program,
// from the server's address. No text holds a token, only the name of the variable the token is in, since
// some of these files are committed. The app (/settings/tokens) and the website (/mcp/) show the same texts.
//
// Read on 2026-12-30, each for how the program reads its file:
// - Claude Code: https://code.claude.com/docs/en/mcp (Project scope, Environment variable expansion)
// - Codex: https://developers.openai.com/codex/mcp (Streamable HTTP servers), now at
//   https://learn.chatgpt.com/docs/extend/mcp
// - Grok Build, which was Cursor: https://cursor.com/docs/mcp (Configuration locations, Config
//   interpolation), now at https://docs.grok.com/build/agents-window/mcp
// - VS Code: https://code.visualstudio.com/docs/copilot/reference/mcp-configuration (Portable
//   configuration, Environment-variable references). Its `.vscode/mcp.json` with a password prompt is
//   deprecated there, and its agent refuses a server that needs a prompt.

/** The programs with a setup text, in the order of their tabs. */
export const agentPrograms = ["claude-code", "codex", "grok-build", "vs-code"] as const;

export type AgentProgram = (typeof agentPrograms)[number];

export type AgentSetupText = {
  programName: string;
  /** The file for one project, from the project's folder. */
  projectFile: string;
  /** The file for every project of the person; null when the program's settings for that are no such file. */
  personalFile: string | null;
  format: "json" | "toml";
  content: string;
};

/** The environment variable every setup text takes the token from. */
export const tokenVariable = "DBTABLESKETCH_TOKEN";

/** What a person has to know about a program's file besides where it is, for the programs that need it. */
export const agentProgramHints: Partial<Record<AgentProgram, string>> = {
  codex: "Codex reads the file of a project only when you have marked the project as trusted.",
  "grok-build": "Grok Build was called Cursor before, and its folder still is.",
};

/** What the server is called in each program's settings. */
export const agentServerName = "dbtablesketch";

/** The address agents connect to; the server's own may have a path. */
export function mcpAddressOf(serverAddress: string): string {
  let addressLength = serverAddress.length;
  while (serverAddress[addressLength - 1] === "/") {
    addressLength -= 1;
  }
  return `${serverAddress.slice(0, addressLength)}/mcp`;
}

/** The setup text of a program for the server at this address. */
export function agentSetupText(program: AgentProgram, serverAddress: string): AgentSetupText {
  return setupTextWriters[program](mcpAddressOf(serverAddress));
}

const setupTextWriters: Record<AgentProgram, (mcpAddress: string) => AgentSetupText> = {
  "claude-code": (mcpAddress) => ({
    programName: "Claude Code",
    projectFile: ".mcp.json",
    personalFile: null,
    format: "json",
    content: jsonSettings({
      type: "http",
      url: mcpAddress,
      headers: { Authorization: `Bearer \${${tokenVariable}}` },
    }),
  }),
  codex: (mcpAddress) => ({
    programName: "Codex",
    projectFile: ".codex/config.toml",
    personalFile: "~/.codex/config.toml",
    format: "toml",
    content: [
      `[mcp_servers.${agentServerName}]`,
      // A JSON string is a TOML string too.
      `url = ${JSON.stringify(mcpAddress)}`,
      `bearer_token_env_var = ${JSON.stringify(tokenVariable)}`,
    ].join("\n"),
  }),
  "grok-build": (mcpAddress) => ({
    programName: "Grok Build",
    projectFile: ".cursor/mcp.json",
    personalFile: "~/.cursor/mcp.json",
    format: "json",
    content: jsonSettings({
      url: mcpAddress,
      headers: { Authorization: `Bearer \${env:${tokenVariable}}` },
    }),
  }),
  "vs-code": (mcpAddress) => ({
    programName: "VS Code",
    projectFile: ".mcp.json",
    personalFile: "~/.copilot/mcp-config.json",
    format: "json",
    content: jsonSettings({
      type: "http",
      url: mcpAddress,
      headers: { Authorization: `Bearer \${${tokenVariable}}` },
      tools: ["*"],
    }),
  }),
};

function jsonSettings(server: Record<string, unknown>): string {
  return JSON.stringify({ mcpServers: { [agentServerName]: server } }, null, 2);
}
