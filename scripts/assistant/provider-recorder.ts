// Stands between the server and a real provider: passes each request and its answer on, and keeps the
// bodies of the requests, since only these say which patches of a model were refused. It keeps no
// header, so the key is nowhere but in the request that goes on.

/** The body of a request, as far as either kind of provider has the same. */
type RequestBody = { messages: Record<string, unknown>[] };

export type ProviderRecorder = {
  /** The address for the server's settings. */
  address: string;
  /** The conversation of the question since the last call, without the instructions; null without one. */
  takeConversation: () => Record<string, unknown>[] | null;
  stop: () => Promise<void>;
};

/** What became of the patches of one answer. */
export type PatchCounts = {
  sent: number;
  refused: number;
  /** Those of `refused` that were no correction of a refused one. */
  refusedAtFirstTry: number;
};

/** How a refusal begins (`QuestionTools::suggest_changes` in the server's `tools.rs`). */
const refusalBeginning = "Nothing of this patch was kept";

const patchTool = "suggest_changes";

/** Headers of one connection, which the next one has of its own. */
const connectionHeaders = ["host", "connection", "content-length", "transfer-encoding"];

/** Starts it before the provider at this address, whose path ends as the server's setting does. */
export function startProviderRecorder(providerAddress: string): ProviderRecorder {
  let lastBody: RequestBody | null = null;
  const recorder = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    // The server decides how long it waits for a silent provider.
    idleTimeout: 0,
    async fetch(request) {
      const body = await request.text();
      lastBody = JSON.parse(body) as RequestBody;
      const headers = new Headers(request.headers);
      for (const name of connectionHeaders) {
        headers.delete(name);
      }
      headers.set("accept-encoding", "identity");
      const { pathname } = new URL(request.url);
      try {
        const answer = await fetch(`${providerAddress.replace(/\/+$/, "")}${pathname}`, {
          method: request.method,
          headers,
          body,
          // The server counts a redirect as a failure, so it has to see it.
          redirect: "manual",
          signal: request.signal,
        });
        const answerHeaders = new Headers();
        for (const name of ["content-type", "retry-after"]) {
          const value = answer.headers.get(name);
          if (value !== null) {
            answerHeaders.set(name, value);
          }
        }
        return new Response(answer.body, { status: answer.status, headers: answerHeaders });
      } catch {
        console.error("The provider could not be reached.");
        return new Response(null, { status: 502 });
      }
    },
  });
  return {
    address: `http://127.0.0.1:${recorder.port}`,
    takeConversation: () => {
      const messages = lastBody?.messages ?? null;
      lastBody = null;
      return messages?.filter((message) => message.role !== "system") ?? null;
    },
    stop: () => recorder.stop(true),
  };
}

type ToolCall = { id: string; name: string };
type ToolResult = { callId: string; content: string };

/** A list in a message, empty when it is something else. */
function listOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

/** The calls in a message of the model, in the form of either kind. */
function toolCallsOf(message: Record<string, unknown>): ToolCall[] {
  const chatCalls = listOf(message.tool_calls).map((call) => ({
    id: String(call.id),
    name: String((call.function as { name: string }).name),
  }));
  const blockCalls = listOf(message.content)
    .filter((block) => block.type === "tool_use")
    .map((block) => ({ id: String(block.id), name: String(block.name) }));
  return [...chatCalls, ...blockCalls];
}

/** The results in a message to the model, in the form of either kind. */
function toolResultsOf(message: Record<string, unknown>): ToolResult[] {
  if (message.role === "tool") {
    return [{ callId: String(message.tool_call_id), content: String(message.content) }];
  }
  return listOf(message.content)
    .filter((block) => block.type === "tool_result")
    .map((block) => ({ callId: String(block.tool_use_id), content: String(block.content) }));
}

/** Counts the patches in the conversation of one question, which has the results of every turn's calls. */
export function countPatches(conversation: Record<string, unknown>[]): PatchCounts {
  const counts: PatchCounts = { sent: 0, refused: 0, refusedAtFirstTry: 0 };
  let patchCallIds = new Set<string>();
  let hasRefusalInThisTurn = false;
  let isCorrecting = false;
  for (const message of conversation) {
    if (message.role === "assistant") {
      // A turn that sends no patch, but reads tables, leaves the correction open.
      const patchCalls = toolCallsOf(message).filter((call) => call.name === patchTool);
      if (patchCallIds.size > 0) {
        isCorrecting = hasRefusalInThisTurn;
      }
      patchCallIds = new Set(patchCalls.map((call) => call.id));
      hasRefusalInThisTurn = false;
      continue;
    }
    for (const result of toolResultsOf(message)) {
      if (!patchCallIds.has(result.callId)) {
        continue;
      }
      counts.sent += 1;
      if (result.content.startsWith(refusalBeginning)) {
        counts.refused += 1;
        counts.refusedAtFirstTry += isCorrecting ? 0 : 1;
        hasRefusalInThisTurn = true;
      }
    }
  }
  return counts;
}
