// An assistant's provider inside a test, on a free port of 127.0.0.1: it speaks either kind of API and
// answers each request as the test says. No key and nothing of the network is needed (AI-11.9).
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type ProviderKind = "openai_compatible" | "anthropic";

/** What the model does in a turn: calls a tool, or says something and is done. */
export type ModelTurn = { tool: string; arguments: unknown } | { text: string };

/** A request as it came, and how many turns of the model were in it already. */
export type ProviderRequest = { bodyText: string; key: string | null; earlierTurnCount: number };

/** An error of the provider, in place of a turn. */
export type ProviderRefusal = { status: number; code: string };

export type FakeAssistantProvider = {
  /** What the admin enters as its address. */
  address: string;
  /** Where the person is told that messages go. */
  host: string;
  /** Every request, the latest last. */
  requests: ProviderRequest[];
  close: () => Promise<void>;
};

/** The events of Chat Completions, as `tests/common/provider_answers.rs` of the server has them. */
function chatCompletion(turn: ModelTurn, callId: string): string {
  const chunk = (delta: unknown, finishReason: string | null) =>
    `data: ${JSON.stringify({
      object: "chat.completion.chunk",
      choices: [{ index: 0, delta, finish_reason: finishReason }],
    })}\n\n`;
  const events =
    "text" in turn
      ? [chunk({ content: turn.text }, null), chunk({}, "stop")]
      : [
          chunk(
            {
              tool_calls: [
                {
                  index: 0,
                  id: callId,
                  type: "function",
                  function: { name: turn.tool, arguments: JSON.stringify(turn.arguments) },
                },
              ],
            },
            null,
          ),
          chunk({}, "tool_calls"),
        ];
  return `${events.join("")}data: [DONE]\n\n`;
}

/** The events of the Messages API, likewise. */
function messageStream(turn: ModelTurn, callId: string): string {
  const block =
    "text" in turn
      ? { type: "text", text: "" }
      : { type: "tool_use", id: callId, name: turn.tool, input: {} };
  const delta =
    "text" in turn
      ? { type: "text_delta", text: turn.text }
      : { type: "input_json_delta", partial_json: JSON.stringify(turn.arguments) };
  const events = [
    { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: block },
    { type: "content_block_delta", index: 0, delta },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "text" in turn ? "end_turn" : "tool_use" },
      usage: { output_tokens: 5 },
    },
    { type: "message_stop" },
  ];
  return events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
}

/** The turn of a model that passes the admin's test request: it has read the word at the beginning. */
export function turnForTestRequest({ bodyText }: ProviderRequest): ModelTurn {
  const word = /The word of this test is (\w+)\./.exec(bodyText)?.[1] ?? "unknown";
  return { tool: "confirm_word", arguments: { word } };
}

/** Starts a provider of this kind that answers each request with what `answerTo` gives for it. */
export async function startFakeAssistantProvider(
  kind: ProviderKind,
  answerTo: (request: ProviderRequest) => ModelTurn | ProviderRefusal,
): Promise<FakeAssistantProvider> {
  const requests: ProviderRequest[] = [];
  const server = createServer((request, response) => {
    let bodyText = "";
    request.setEncoding("utf8");
    request.on("data", (piece: string) => (bodyText += piece));
    request.on("end", () => {
      const { messages } = JSON.parse(bodyText) as { messages: { role: string }[] };
      const key = request.headers.authorization ?? request.headers["x-api-key"];
      const providerRequest: ProviderRequest = {
        bodyText,
        key: key === undefined ? null : String(key),
        earlierTurnCount: messages.filter((message) => message.role === "assistant").length,
      };
      requests.push(providerRequest);
      const answer = answerTo(providerRequest);
      if ("status" in answer) {
        response.writeHead(answer.status, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { code: answer.code, type: answer.code } }));
        return;
      }
      const write = kind === "anthropic" ? messageStream : chatCompletion;
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(write(answer, `call_${providerRequest.earlierTurnCount}`));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    address: `http://${host}/v1`,
    host,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
