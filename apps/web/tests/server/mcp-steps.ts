// A tool of `/mcp` called as an agent's program does (MC-01), for the browser tests. No assertion prints a
// token.
const revision = "2025-11-25";

export type ToolAnswer = { status: number; text: string };

/** Calls the tool without the cookie of the page, and without a token where it is null. */
export async function callAgentTool(
  origin: string,
  tokenText: string | null,
  toolName: string,
  toolArguments: Record<string, unknown>,
): Promise<ToolAnswer> {
  const answer = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": revision,
      ...(tokenText === null ? {} : { Authorization: `Bearer ${tokenText}` }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: toolName, arguments: toolArguments },
    }),
  });
  const body = (await answer.json()) as { result?: { content: { text: string }[] } };
  return { status: answer.status, text: body.result?.content[0]?.text ?? "" };
}
