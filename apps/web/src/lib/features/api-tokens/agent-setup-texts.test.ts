import { expect, test } from "vitest";

import {
  agentPrograms,
  agentSetupText,
  mcpAddressOf,
  tokenVariable,
  type AgentProgram,
} from "@dbtablesketch/core-protocol/agent-setup-texts";
import { connectionOfProgram, parseSetupText } from "./read-agent-setup-text.ts";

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

test.each<[AgentProgram, unknown]>([
  [
    "claude-code",
    {
      mcpServers: {
        dbtablesketch: {
          type: "http",
          url: "https://diagrams.example.com/mcp",
          headers: { Authorization: "Bearer ${DBTABLESKETCH_TOKEN}" },
        },
      },
    },
  ],
  [
    "codex",
    {
      mcp_servers: {
        dbtablesketch: {
          url: "https://diagrams.example.com/mcp",
          bearer_token_env_var: "DBTABLESKETCH_TOKEN",
        },
      },
    },
  ],
  [
    "grok-build",
    {
      mcpServers: {
        dbtablesketch: {
          url: "https://diagrams.example.com/mcp",
          headers: { Authorization: "Bearer ${env:DBTABLESKETCH_TOKEN}" },
        },
      },
    },
  ],
  [
    "vs-code",
    {
      mcpServers: {
        dbtablesketch: {
          type: "http",
          url: "https://diagrams.example.com/mcp",
          headers: { Authorization: "Bearer ${DBTABLESKETCH_TOKEN}" },
          tools: ["*"],
        },
      },
    },
  ],
])("MC-05.4 the text for %s parses into the fields of its documentation", (program, fields) => {
  expect(parseSetupText(agentSetupText(program, serverAddress))).toEqual(fields);
});

test.each(agentPrograms)(
  "MC-05.4 %s finds the address and the header with the variable's value",
  (program) => {
    const setupText = agentSetupText(program, serverAddress);
    expect(
      connectionOfProgram(program, setupText, { [tokenVariable]: "value-in-variable" }),
    ).toEqual({
      url: "https://diagrams.example.com/mcp",
      headers: { Authorization: "Bearer value-in-variable" },
    });
  },
);

test("MC-05.4 a program does not fill in the placeholder of another one", () => {
  const environment = { [tokenVariable]: "value-in-variable" };
  const plainText = agentSetupText("claude-code", serverAddress);
  const prefixedText = agentSetupText("grok-build", serverAddress);
  expect(connectionOfProgram("grok-build", plainText, environment).headers).toEqual({
    Authorization: "Bearer ${DBTABLESKETCH_TOKEN}",
  });
  // Without a type the entry is no HTTP server for the other two.
  expect(() => connectionOfProgram("claude-code", prefixedText, environment)).toThrow("type");
  expect(() => connectionOfProgram("vs-code", prefixedText, environment)).toThrow("type");
});
