// An assistant's provider inside a test, on a free port of 127.0.0.1: it speaks either kind of API and
// answers each request as the test says. No key and nothing of the network is needed (AI-11.9).
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type ProviderKind = "openai_compatible" | "anthropic";

/** The end of what the model says, which the provider holds back until it is released. */
export type HeldBackText = { text: string; whenReleased: Promise<void> };

/**
 * What the model does in a turn: calls a tool, or says something and is done. `isCutOff`: it reaches the
 * longest answer in the middle of its next call. `pieces`: a long text in many small events, some of
 * them every few milliseconds.
 */
export type ModelTurn =
  | { tool: string; arguments: unknown; isCutOff?: boolean }
  | { text: string; heldBack?: HeldBackText }
  | { pieces: readonly string[] };

/** The events of a turn, and how many of them are sent before what is held back. */
type TurnEvents = { events: string[]; countBeforeHeldBack: number };

/** How a long text is written: about 128,000 tokens in 16 seconds, with four of them in a piece. */
const piecesAtATime = 20;
const millisecondsBetweenPieces = 10;
/** What there is of the call in which an answer is cut off. */
const begunCall = '{"version":1,"ops":[{"op":"table.add"';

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
  /** How many requests the server ended before they had their whole answer. */
  brokenOffCount: () => number;
  close: () => Promise<void>;
};

/** The texts of a turn that says something; null for one that calls a tool. */
function textsOf(turn: ModelTurn): readonly string[] | null {
  if ("tool" in turn) {
    return null;
  }
  if ("pieces" in turn) {
    return turn.pieces;
  }
  return turn.heldBack === undefined ? [turn.text] : [turn.text, turn.heldBack.text];
}

/** The calls of a turn: one, and a begun one after it when the answer is cut off. */
const callsOf = (turn: ModelTurn, callId: string) =>
  "tool" in turn
    ? [
        { id: callId, name: turn.tool, arguments: JSON.stringify(turn.arguments) },
        ...(turn.isCutOff ? [{ id: `${callId}_cut`, name: turn.tool, arguments: begunCall }] : []),
      ]
    : [];

const isCutOff = (turn: ModelTurn): boolean => "tool" in turn && turn.isCutOff === true;

/** The events of Chat Completions, as `tests/common/provider_answers.rs` of the server has them. */
function chatCompletion(turn: ModelTurn, callId: string): TurnEvents {
  const chunk = (delta: unknown, finishReason: string | null) =>
    `data: ${JSON.stringify({
      object: "chat.completion.chunk",
      choices: [{ index: 0, delta, finish_reason: finishReason }],
    })}\n\n`;
  const texts = textsOf(turn);
  const calls = callsOf(turn, callId).map((call, index) =>
    chunk(
      {
        tool_calls: [
          {
            index,
            id: call.id,
            type: "function",
            function: { name: call.name, arguments: call.arguments },
          },
        ],
      },
      null,
    ),
  );
  const events = [
    ...(texts ?? []).map((text) => chunk({ content: text }, null)),
    ...calls,
    chunk({}, isCutOff(turn) ? "length" : texts === null ? "tool_calls" : "stop"),
  ];
  return { events: [...events, "data: [DONE]\n\n"], countBeforeHeldBack: 1 };
}

/** The events of the Messages API, likewise. */
function messageStream(turn: ModelTurn, callId: string): TurnEvents {
  const texts = textsOf(turn);
  const blocks =
    texts === null
      ? callsOf(turn, callId).map(({ id, name, arguments: callArguments }) => ({
          block: { type: "tool_use", id, name, input: {} },
          deltas: [{ type: "input_json_delta", partial_json: callArguments }],
        }))
      : [
          {
            block: { type: "text", text: "" },
            deltas: texts.map((text) => ({ type: "text_delta", text })),
          },
        ];
  const stopReason = isCutOff(turn) ? "max_tokens" : texts === null ? "tool_use" : "end_turn";
  const events = [
    { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 1 } } },
    ...blocks.flatMap(({ block, deltas }, index) => [
      { type: "content_block_start", index, content_block: block },
      ...deltas.map((delta) => ({ type: "content_block_delta", index, delta })),
      { type: "content_block_stop", index },
    ]),
    {
      type: "message_delta",
      delta: { stop_reason: stopReason },
      usage: { output_tokens: 5 },
    },
    { type: "message_stop" },
  ];
  return {
    events: events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
    countBeforeHeldBack: 3,
  };
}

/** The turn of a model that passes the admin's test request: it has read the word at the beginning. */
export function turnForTestRequest({ bodyText }: ProviderRequest): ModelTurn {
  const word = /The word of this test is (\w+)\./.exec(bodyText)?.[1] ?? "unknown";
  return { tool: "confirm_word", arguments: { word } };
}

/** Writes these events a few at a time, until all are there or the connection is gone. */
function writeSlowly(response: ServerResponse, events: readonly string[]): void {
  let writtenCount = 0;
  const timer = setInterval(() => {
    response.write(events.slice(writtenCount, writtenCount + piecesAtATime).join(""));
    writtenCount += piecesAtATime;
    if (writtenCount >= events.length) {
      clearInterval(timer);
      response.end();
    }
  }, millisecondsBetweenPieces);
  response.on("close", () => clearInterval(timer));
}

/**
 * Starts a provider of this kind that answers each request with what `answerTo` gives for it, once that
 * is there.
 */
export async function startFakeAssistantProvider(
  kind: ProviderKind,
  answerTo: (
    request: ProviderRequest,
  ) => ModelTurn | ProviderRefusal | Promise<ModelTurn | ProviderRefusal>,
): Promise<FakeAssistantProvider> {
  const requests: ProviderRequest[] = [];
  let brokenOffCount = 0;
  const server = createServer((request, response) => {
    let bodyText = "";
    request.setEncoding("utf8");
    request.on("data", (piece: string) => (bodyText += piece));
    request.on("end", async () => {
      const { messages } = JSON.parse(bodyText) as { messages: { role: string }[] };
      const key = request.headers.authorization ?? request.headers["x-api-key"];
      const providerRequest: ProviderRequest = {
        bodyText,
        key: key === undefined ? null : String(key),
        earlierTurnCount: messages.filter((message) => message.role === "assistant").length,
      };
      requests.push(providerRequest);
      const answer = await answerTo(providerRequest);
      if ("status" in answer) {
        response.writeHead(answer.status, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { code: answer.code, type: answer.code } }));
        return;
      }
      const write = kind === "anthropic" ? messageStream : chatCompletion;
      response.writeHead(200, { "content-type": "text/event-stream" });
      const { events, countBeforeHeldBack } = write(
        answer,
        `call_${providerRequest.earlierTurnCount}`,
      );
      if ("pieces" in answer) {
        writeSlowly(response, events);
        return;
      }
      if (!("text" in answer) || answer.heldBack === undefined) {
        response.end(events.join(""));
        return;
      }
      response.on("close", () => {
        brokenOffCount += response.writableFinished ? 0 : 1;
      });
      response.write(events.slice(0, countBeforeHeldBack).join(""));
      void answer.heldBack.whenReleased.then(() => {
        if (!response.destroyed) {
          response.end(events.slice(countBeforeHeldBack).join(""));
        }
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    address: `http://${host}/v1`,
    host,
    requests,
    brokenOffCount: () => brokenOffCount,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
