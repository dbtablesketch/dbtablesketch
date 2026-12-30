// Reads a setup text as the program it is for does (MC-05.4). Only tests use this: the unit test of the
// texts, and tests/server/agent-setup-texts.spec.ts, which connects with what is found here. What each
// program does is in its documentation, whose addresses are in agent-setup-texts.ts (read on 2026-12-30).
import { execFileSync } from "node:child_process";

import {
  agentServerName,
  type AgentProgram,
  type AgentSetupText,
} from "@dbtablesketch/core-protocol/agent-setup-texts";

/** Where a program connects to, and the headers it sends. */
export type AgentConnection = { url: string; headers: Record<string, string> };

export type EnvironmentVariables = Record<string, string | undefined>;

type ServerSettings = {
  type?: string;
  url?: string;
  headers?: Record<string, string>;
  bearer_token_env_var?: string;
};

type SettingsFile = {
  mcpServers?: Record<string, ServerSettings>;
  mcp_servers?: Record<string, ServerSettings>;
};

/** The fields of a setup text; throws when it is no JSON or TOML. */
export function parseSetupText({
  format,
  content,
}: Pick<AgentSetupText, "format" | "content">): unknown {
  return JSON.parse(format === "json" ? content : tomlAsJson(content));
}

/** The connection a program makes from a setup text with these environment variables. */
export function connectionOfProgram(
  program: AgentProgram,
  setupText: Pick<AgentSetupText, "format" | "content">,
  environment: EnvironmentVariables,
): AgentConnection {
  return connectionReaders[program](parseSetupText(setupText) as SettingsFile, environment);
}

const connectionReaders: Record<
  AgentProgram,
  (settings: SettingsFile, environment: EnvironmentVariables) => AgentConnection
> = {
  // `${NAME}` in the address and the headers. An entry with an address and no type is skipped.
  "claude-code": ({ mcpServers }, environment) => {
    const server = httpServerOf(mcpServers);
    return {
      url: withVariables(addressOf(server), plainReference, environment),
      headers: headersWithVariables(server, plainReference, environment),
    };
  },
  // No placeholder: a field names the variable, and the program makes the header itself.
  codex: ({ mcp_servers: servers }, environment) => {
    const server = serverOf(servers);
    const tokenText = environment[server.bearer_token_env_var ?? ""];
    const headers: Record<string, string> =
      tokenText === undefined ? {} : { Authorization: `Bearer ${tokenText}` };
    return { url: addressOf(server), headers };
  },
  // `${env:NAME}` in the address and the headers. An address needs no type.
  "grok-build": ({ mcpServers }, environment) => {
    const server = serverOf(mcpServers);
    return {
      url: withVariables(addressOf(server), prefixedReference, environment),
      headers: headersWithVariables(server, prefixedReference, environment),
    };
  },
  // `${NAME}` in the headers only.
  "vs-code": ({ mcpServers }, environment) => {
    const server = httpServerOf(mcpServers);
    return {
      url: addressOf(server),
      headers: headersWithVariables(server, plainReference, environment),
    };
  },
};

const plainReference = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
const prefixedReference = /\$\{env:([A-Za-z_][A-Za-z0-9_]*)\}/g;

function serverOf(servers: Record<string, ServerSettings> | undefined): ServerSettings {
  const server = servers?.[agentServerName];
  if (server === undefined) {
    throw new Error(`the settings have no server ${agentServerName}`);
  }
  return server;
}

function httpServerOf(servers: Record<string, ServerSettings> | undefined): ServerSettings {
  const server = serverOf(servers);
  if (server.type !== "http") {
    throw new Error("the server's type is not http");
  }
  return server;
}

function addressOf({ url }: ServerSettings): string {
  if (url === undefined) {
    throw new Error("the server has no url");
  }
  return url;
}

function headersWithVariables(
  { headers = {} }: ServerSettings,
  reference: RegExp,
  environment: EnvironmentVariables,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      withVariables(value, reference, environment),
    ]),
  );
}

/** A reference to a variable that is not set stays as it is written. */
function withVariables(text: string, reference: RegExp, environment: EnvironmentVariables): string {
  return text.replace(reference, (written, name: string) => environment[name] ?? written);
}

/** Bun reads TOML itself, but Playwright runs on Node, so a process of Bun's own reads it. */
function tomlAsJson(content: string): string {
  const script = "console.log(JSON.stringify(Bun.TOML.parse(await Bun.stdin.text())))";
  return execFileSync("bun", ["-e", script], { input: content, encoding: "utf8" });
}
