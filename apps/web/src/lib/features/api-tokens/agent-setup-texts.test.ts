import { expect, test } from "vitest";

import {
  agentPrograms,
  agentSetupText,
  mcpAddressOf,
  tokenVariable,
  type AgentProgram,
} from "./agent-setup-texts.ts";

const serverAddress = "https://diagrams.example.com";

test("MC-05.3 there is a text for each of the four programs, with the file it goes into", () => {
  const files = agentPrograms.map((program) => {
    const { programName, projectFile } = agentSetupText(program, serverAddress);
    return [programName, projectFile];
  });
  expect(files).toEqual([
    ["Claude Code", ".mcp.json"],
    ["Codex", ".codex/config.toml"],
    ["Grok Build", ".cursor/mcp.json"],
    ["VS Code", ".mcp.json"],
  ]);
});

test.each<[AgentProgram, string]>([
  ["claude-code", `"Authorization": "Bearer \${DBTABLESKETCH_TOKEN}"`],
  ["codex", `bearer_token_env_var = "DBTABLESKETCH_TOKEN"`],
  ["grok-build", `"Authorization": "Bearer \${env:DBTABLESKETCH_TOKEN}"`],
  ["vs-code", `"Authorization": "Bearer \${DBTABLESKETCH_TOKEN}"`],
])("MC-05.3 the text for %s has the address and only the variable's name", (program, reference) => {
  const { content } = agentSetupText(program, serverAddress);
  expect(content).toContain(`"${serverAddress}/mcp"`);
  expect(content).toContain(reference);
  expect(content.split(tokenVariable)).toHaveLength(2);
  expect(content).not.toContain("dbts_pat_");
});

test("MC-05.3 the address keeps the server's path, with or without a slash at its end", () => {
  expect(mcpAddressOf("https://example.com/diagrams")).toBe("https://example.com/diagrams/mcp");
  expect(mcpAddressOf("https://example.com/diagrams/")).toBe("https://example.com/diagrams/mcp");
  expect(mcpAddressOf("http://127.0.0.1:8080/")).toBe("http://127.0.0.1:8080/mcp");
});
