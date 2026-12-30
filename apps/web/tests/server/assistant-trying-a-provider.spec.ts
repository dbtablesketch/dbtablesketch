// The script with which a person tries a real provider (`scripts/assistant/try-real-provider.ts`, D32),
// whole: it starts the real server by itself and asks its ten requests, here of a provider inside the
// test, in the form of either kind. No key and nothing of the network is needed.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

const repositoryFolder = fileURLToPath(new URL("../../../../", import.meta.url));
const providerKey = "key-of-a-test-".repeat(2);
const requestCount = 10;

type ProviderKind = "openai_compatible" | "anthropic";

/** What the model does in a turn: calls `suggest_changes` with this, or says it is done. */
type ModelTurn = { patch: unknown } | { text: string };

const misfit = { version: 1, ops: [{ op: "table.delete", id: "no-such-table" }] };
const fitting = {
  version: 1,
  ops: [{ op: "table.add", table: { id: "new_harbors", name: "harbors" } }],
};

/** A patch that does not fit, then one that does, then a few words. */
const turns: ModelTurn[] = [{ patch: misfit }, { patch: fitting }, { text: "Harbors are new." }];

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
                  function: { name: "suggest_changes", arguments: JSON.stringify(turn.patch) },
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
      : { type: "tool_use", id: callId, name: "suggest_changes", input: {} };
  const delta =
    "text" in turn
      ? { type: "text_delta", text: turn.text }
      : { type: "input_json_delta", partial_json: JSON.stringify(turn.patch) };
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

type StartedProvider = { address: string; keys: string[]; close: () => Promise<void> };

/** A provider that answers each question with the turns above, one for each request. */
async function startProvider(kind: ProviderKind): Promise<StartedProvider> {
  const keys: string[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (piece: string) => (body += piece));
    request.on("end", () => {
      keys.push(String(request.headers.authorization ?? request.headers["x-api-key"]));
      const { messages } = JSON.parse(body) as { messages: { role: string }[] };
      const position = messages.filter((message) => message.role === "assistant").length;
      const turn = turns[position] ?? { text: "Nothing more." };
      const write = kind === "anthropic" ? messageStream : chatCompletion;
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(write(turn, `call_${position}`));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
    keys,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

/** Runs the script to its end and gives its exit code and everything it said. */
function runScript(
  outputFolder: string,
  settings: Record<string, string>,
): Promise<{ exitCode: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const script = spawn("bun", ["scripts/assistant/try-real-provider.ts", outputFolder], {
      cwd: repositoryFolder,
      env: { ...process.env, ...settings },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    for (const stream of [script.stdout, script.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", (piece: string) => (output += piece));
    }
    script.once("error", reject);
    script.once("close", (exitCode) => resolve({ exitCode, output }));
  });
}

for (const kind of ["openai_compatible", "anthropic"] as const) {
  test(`the script tries a provider of the kind ${kind} and writes what came back`, async () => {
    test.setTimeout(120_000);
    const provider = await startProvider(kind);
    const outputFolder = test.info().outputPath("tried");
    try {
      const { exitCode, output } = await runScript(outputFolder, {
        DBTABLESKETCH_ASSISTANT_KIND: kind,
        DBTABLESKETCH_ASSISTANT_ADDRESS: provider.address,
        DBTABLESKETCH_ASSISTANT_MODEL: "example-model",
        DBTABLESKETCH_ASSISTANT_KEY: providerKey,
      });
      expect(exitCode, output).toBe(0);
      expect(output).not.toContain(providerKey);
    } finally {
      await provider.close();
    }

    expect(provider.keys).toHaveLength(requestCount * turns.length);
    expect(provider.keys.every((key) => key.endsWith(providerKey))).toBe(true);

    const summary = readFileSync(join(outputFolder, "summary.md"), "utf8");
    expect(summary).toContain("10 of 20 patches were refused at the first try.");
    expect(summary).not.toContain("not applied");
    const folders = readdirSync(outputFolder).filter((name) => name !== "summary.md");
    expect(folders).toHaveLength(requestCount);
    for (const folder of folders) {
      const read = (fileName: string) => readFileSync(join(outputFolder, folder, fileName), "utf8");
      const tableNames = (fileName: string) =>
        (
          JSON.parse(read(fileName)) as { schema: { tables: { name: string }[] } }
        ).schema.tables.map((table) => table.name);
      expect(tableNames("after.dbts.json")).toEqual([...tableNames("before.dbts.json"), "harbors"]);
      expect(read("answer.md")).toContain("Harbors are new.");
      for (const fileName of readdirSync(join(outputFolder, folder))) {
        expect(read(fileName)).not.toContain(providerKey);
      }
    }
  });
}
