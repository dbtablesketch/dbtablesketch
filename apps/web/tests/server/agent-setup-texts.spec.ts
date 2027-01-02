// The settings of Connect an agent really connect (MC-05.4): each text is copied from the page, read as its
// program reads it, and the official SDK connects to `/mcp` of the real binary with the address and the
// headers found in it. No assertion prints the token.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { Page } from "@playwright/test";

import {
  agentPrograms,
  agentSetupText,
  tokenVariable,
  type AgentProgram,
} from "@dbtablesketch/core-protocol/agent-setup-texts";
import {
  connectionOfProgram,
  type AgentConnection,
} from "../../src/lib/features/api-tokens/read-agent-setup-text";
import { readClipboardText } from "../e2e/clipboard-steps";
import { admin, setUpThroughApi, signInPage } from "./account-steps";
import { makePersonalTokenThroughApi } from "./api-token-steps";
import { expect, test } from "./server-fixture";

/** What Copy puts on the clipboard in the program's tab. */
async function copySetupText(page: Page, programName: string): Promise<string> {
  const section = page.getByRole("region", { name: "Connect an agent" });
  await section.getByRole("tab", { name: programName }).click();
  await expect(section.getByRole("tabpanel", { name: programName })).toBeVisible();
  await section.getByRole("button", { name: "Copy" }).click();
  const clipboardText = () => readClipboardText(page);
  await expect.poll(clipboardText).toContain(tokenVariable);
  return clipboardText();
}

/** The names of the tools a client lists over this connection. */
async function listToolNames({ url, headers }: AgentConnection): Promise<string[]> {
  const client = new Client({ name: "dbtablesketch-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } });
  try {
    // The SDK's own types differ in whether `sessionId` may be undefined.
    await client.connect(transport as Transport);
    const { tools } = await client.listTools();
    return tools.map(({ name }) => name);
  } finally {
    await client.close();
  }
}

/** The same text with the name of what carries the token changed, as a slip in ours would. */
function withWrongName(program: AgentProgram, content: string): string {
  const [name, wrongName] =
    program === "codex"
      ? ["bearer_token_env_var", "bearer_token_variable"]
      : ['"Authorization"', '"X-Authorization"'];
  expect(content).toContain(name);
  return content.replace(name, wrongName);
}

for (const program of agentPrograms) {
  const { programName, format } = agentSetupText(program, "https://your-server.example");

  test(`MC-05.4 the copied text for ${programName} connects and lists the tools, and one with a wrong name does not`, async ({
    page,
    context,
    request,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await setUpThroughApi(request);
    const environment = {
      [tokenVariable]: await makePersonalTokenThroughApi(request, "My agent", admin.password),
    };
    await signInPage(page, admin);
    await page.goto("/settings/tokens");
    const content = await copySetupText(page, programName);

    const connection = connectionOfProgram(program, { format, content }, environment);
    expect(await listToolNames(connection)).toContain("get_schema");

    const wrongText = { format, content: withWrongName(program, content) };
    const wrongConnection = connectionOfProgram(program, wrongText, environment);
    await expect(listToolNames(wrongConnection)).rejects.toMatchObject({ code: 401 });
  });
}
