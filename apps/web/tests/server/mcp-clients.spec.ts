// Programs we did not write, against `/mcp` of the real binary (MC-01.3): the official TypeScript client of
// the newest revision and the official SDK of 2025-11-25. A test of our own would share our own misreading
// of the protocol. The conformance suite is in mcp-conformance.spec.ts. No assertion prints the token.
import { readFileSync } from "node:fs";

import {
  Client as NewestClient,
  StreamableHTTPClientTransport as NewestTransport,
} from "@modelcontextprotocol/client";
import { Client as InitializingClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as InitializingTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

import { admin, setUpThroughApi } from "./account-steps";
import { makePersonalTokenThroughApi } from "./api-token-steps";
import { expect, test } from "./server-fixture";

/** What the test needs of a client, which both have. */
type ConnectedClient = {
  serverName: string | undefined;
  revision: string | undefined;
  listTools: () => Promise<{ tools: { name: string }[] }>;
  callTool: (call: { name: string; arguments: Record<string, unknown> }) => Promise<unknown>;
  close: () => Promise<void>;
};

const clientInfo = { name: "dbtablesketch-test", version: "1.0.0" };

const toolsFile = new URL(
  "../../../../crates/dbtablesketch-server/mcp/tools.json",
  import.meta.url,
);

async function connectNewestClient(endpoint: URL, tokenText: string): Promise<ConnectedClient> {
  // Pinned, the client never falls back to `initialize`.
  const client = new NewestClient(clientInfo, {
    versionNegotiation: { mode: { pin: "2026-07-28" } },
  });
  const headers = { Authorization: `Bearer ${tokenText}` };
  await client.connect(new NewestTransport(endpoint, { requestInit: { headers } }));
  return {
    serverName: client.getServerVersion()?.name,
    revision: client.getNegotiatedProtocolVersion(),
    listTools: () => client.listTools(),
    callTool: (call) => client.callTool(call),
    close: () => client.close(),
  };
}

async function connectInitializingClient(
  endpoint: URL,
  tokenText: string,
): Promise<ConnectedClient> {
  const client = new InitializingClient(clientInfo);
  const headers = { Authorization: `Bearer ${tokenText}` };
  const transport = new InitializingTransport(endpoint, { requestInit: { headers } });
  // The SDK's own types differ in whether `sessionId` may be undefined.
  await client.connect(transport as Transport);
  return {
    serverName: client.getServerVersion()?.name,
    revision: transport.protocolVersion,
    listTools: () => client.listTools(),
    callTool: (call) => client.callTool(call),
    close: () => client.close(),
  };
}

/** The text of a tool's answer that is no error. */
async function answerOf(
  client: ConnectedClient,
  name: string,
  toolArguments: Record<string, unknown>,
): Promise<string> {
  const answer = (await client.callTool({ name, arguments: toolArguments })) as {
    isError?: boolean;
    content: { type: string; text?: string }[];
  };
  const text = answer.content[0]?.text ?? "";
  expect(answer.isError ?? false, text).toBe(false);
  expect(answer.content).toHaveLength(1);
  return text;
}

/** The first group of the pattern, which the answer has to have. */
function readFrom(text: string, pattern: RegExp): string {
  const found = pattern.exec(text)?.[1];
  expect(found, `${pattern} in ${text}`).toBeDefined();
  return found!;
}

for (const { clientName, revision, connect } of [
  {
    clientName: "the official client of the newest revision",
    revision: "2026-07-28",
    connect: connectNewestClient,
  },
  {
    clientName: "the official SDK of 2025-11-25",
    revision: "2025-11-25",
    connect: connectInitializingClient,
  },
]) {
  test(`MC-01.3 ${clientName} lists the tools, creates and reads a diagram and sends a proposal`, async ({
    request,
    server,
  }) => {
    await setUpThroughApi(request);
    const tokenText = await makePersonalTokenThroughApi(
      request,
      "Example agent",
      admin.password,
      "read_write",
    );
    const client = await connect(new URL("/mcp", server.origin), tokenText);
    try {
      expect(client.serverName).toBe("DBTableSketch");
      expect(client.revision).toBe(revision);

      const { tools } = await client.listTools();
      const written = JSON.parse(readFileSync(toolsFile, "utf8")) as { tools: { name: string }[] };
      expect(tools.map(({ name }) => name).sort()).toEqual(
        written.tools.map(({ name }) => name).sort(),
      );

      const created = await answerOf(client, "create_diagram", {
        name: "Bookshop",
        ddl: "CREATE TABLE books (id int PRIMARY KEY, title varchar(200) NOT NULL);",
        dialect: "mysql",
      });
      const diagramId = readFrom(created, /^- id: "([^"]+)"$/m);
      const stored = await request.get("/api/diagrams");
      expect(await stored.json()).toEqual([
        expect.objectContaining({ id: diagramId, name: "Bookshop" }),
      ]);

      const schema = await answerOf(client, "get_schema", {
        diagram_id: diagramId,
        with_ids: true,
      });
      expect(schema).toContain("title");
      const tableId = readFrom(schema, /^- table books: `([^`]+)`$/m);

      const proposed = await answerOf(client, "propose_diagram_changes", {
        diagram_id: diagramId,
        title: "Add the year",
        patch: {
          version: 1,
          ops: [{ op: "column.add", table_id: tableId, column: { id: "year", name: "year" } }],
        },
      });
      const proposalId = readFrom(proposed, /^- id: "([^"]+)"$/m);
      const status = await answerOf(client, "get_proposal_status", { proposal_id: proposalId });
      expect(status).toContain("It is open");
      const proposals = await request.get(`/api/diagrams/${diagramId}/proposals`);
      expect(await proposals.json()).toMatchObject({ open_count: 1 });
    } finally {
      await client.close();
    }
  });
}
