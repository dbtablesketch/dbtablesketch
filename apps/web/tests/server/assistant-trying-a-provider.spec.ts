// The script with which a person tries a real provider (`scripts/assistant/try-real-provider.ts`, D32),
// whole: it starts the real server by itself and asks its ten requests, here of a provider inside the
// test, in the form of either kind. No key and nothing of the network is needed.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

import { startFakeAssistantProvider, type ModelTurn } from "./fake-assistant-provider";

const repositoryFolder = fileURLToPath(new URL("../../../../", import.meta.url));
const providerKey = "key-of-a-test-".repeat(2);
const requestCount = 10;

const misfit = { version: 1, ops: [{ op: "table.delete", id: "no-such-table" }] };
const fitting = {
  version: 1,
  ops: [{ op: "table.add", table: { id: "new_harbors", name: "harbors" } }],
};

/** A patch that does not fit, then one that does, then a few words. */
const turns: ModelTurn[] = [
  { tool: "suggest_changes", arguments: misfit },
  { tool: "suggest_changes", arguments: fitting },
  { text: "Harbors are new." },
];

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
    const provider = await startFakeAssistantProvider(
      kind,
      ({ earlierTurnCount }) => turns[earlierTurnCount] ?? { text: "Nothing more." },
    );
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

    expect(provider.requests).toHaveLength(requestCount * turns.length);
    expect(provider.requests.every(({ key }) => key?.endsWith(providerKey))).toBe(true);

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
