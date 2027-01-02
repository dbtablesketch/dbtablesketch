// Tries the assistant with a real provider (D32 in docs/plans/04-decisions.md, What the tests prove, and
// what they do not). Starts the server from this checkout with a data folder of its own, asks it the ten
// requests of `fixed-requests.ts`, and writes what came back for a person to read. It costs what the
// provider takes for ten questions. CI never runs it with a real provider.
//
// Build the server first (`cargo build -p dbtablesketch-server`), or name a binary in
// DBTABLESKETCH_BINARY. The provider is named by the server's own variables: DBTABLESKETCH_ASSISTANT_KIND,
// _ADDRESS, _MODEL and _KEY, and when needed _MAX_ANSWER_TOKENS and _REASONING_EFFORT.
//
//     DBTABLESKETCH_ASSISTANT_KIND=openai_compatible \
//     DBTABLESKETCH_ASSISTANT_ADDRESS=http://localhost:11434/v1 \
//     DBTABLESKETCH_ASSISTANT_MODEL=<model> bun scripts/assistant/try-real-provider.ts <output folder>
//
// The folder gets `summary.md` and one folder for each request: `answer.md`, `events.json` (what the
// browser would get), `conversation.json` (what the model was sent, without the instructions),
// `before.dbts.json` and, when changes were suggested, `after.dbts.json` with all of them applied. Look
// for wrong keys, missing relationships and invented tables. The key is written nowhere.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

import { type DiagramDocument, type FixedRequest, fixedRequests } from "./fixed-requests";
import { type PatchCounts, countPatches, startProviderRecorder } from "./provider-recorder";

/** An event of an answer (docs/plans/13-assistant-answers.md). */
export type AnswerEvent = { type: string } & Record<string, unknown>;

type Finding = { title: string; reason: string };

/** What came of one request. */
export type RequestResult = {
  name: string;
  text: string;
  events: AnswerEvent[];
  patches: PatchCounts;
  seconds: number;
  /** Why the suggestion could not be applied; null when it was, or when there was none. */
  applyProblem: string | null;
};

type RunningServer = { origin: string; stop: () => Promise<void> };

const startupTimeoutMilliseconds = 30_000;
const applyTimeoutMilliseconds = 30_000;
const repositoryFolder = join(import.meta.dir, "..", "..");
const assistantVariables = "DBTABLESKETCH_ASSISTANT_";

/** The events in the text of a stream, without the signs of life. */
export function readEvents(stream: string): AnswerEvent[] {
  return stream
    .split("\n\n")
    .filter((piece) => piece.startsWith("data: "))
    .map((piece) => JSON.parse(piece.slice("data: ".length)) as AnswerEvent);
}

function findFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const listener = createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      listener.close(() => {
        if (address === null || typeof address === "string") {
          reject(new Error("There is no free port."));
        } else {
          resolvePort(address.port);
        }
      });
    });
  });
}

function stopProcess(serverProcess: ChildProcess): Promise<void> {
  if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolveStopped) => {
    serverProcess.once("exit", () => resolveStopped());
    serverProcess.kill();
  });
}

/** Starts the server with the provider's settings, but with the recorder in the provider's place. */
async function startServer(recorderAddress: string, dataFolder: string): Promise<RunningServer> {
  const binary =
    process.env.DBTABLESKETCH_BINARY ?? join(repositoryFolder, "target", "debug", "dbtablesketch");
  // Other settings of whoever runs this are of another server.
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("DBTABLESKETCH_") || name.startsWith(assistantVariables),
    ),
  );
  const port = await findFreePort();
  const serverProcess = spawn(
    binary,
    ["--host", "127.0.0.1", "--port", String(port), "--data-dir", join(dataFolder, "data")],
    {
      cwd: dataFolder,
      env: {
        ...environment,
        DBTABLESKETCH_LOG_FORMAT: "json",
        DBTABLESKETCH_ASSISTANT_ADDRESS: recorderAddress,
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const origin = await new Promise<string>((resolveOrigin, reject) => {
    const startupTimer = setTimeout(
      () => reject(new Error("The server did not start within 30 seconds.")),
      startupTimeoutMilliseconds,
    );
    serverProcess.once("error", (error) => reject(error));
    serverProcess.once("exit", () => reject(new Error("The server ended before it listened.")));
    // Every line is read, so that the pipe never fills.
    createInterface({ input: serverProcess.stdout }).on("line", (line) => {
      if (line.includes('"message":"listening')) {
        clearTimeout(startupTimer);
        resolveOrigin(`http://127.0.0.1:${port}`);
      }
    });
  }).catch(async (error: unknown) => {
    await stopProcess(serverProcess);
    throw error;
  });
  return { origin, stop: () => stopProcess(serverProcess) };
}

/** The person who asks: the first account of the new server. */
class Asker {
  private constructor(
    private readonly origin: string,
    private readonly cookie: string,
    private readonly appVersion: string,
  ) {}

  static async setUp(origin: string): Promise<Asker> {
    const health = (await (await fetch(`${origin}/api/health`)).json()) as { version: string };
    const answer = await fetch(`${origin}/api/setup`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        name: "Shibbir",
        email: "shibbir@example.com",
        password: crypto.randomUUID(),
      }),
    });
    const cookie = answer.headers.get("set-cookie")?.split(";")[0];
    if (answer.status !== 201 || cookie === undefined) {
      throw new Error(`The server could not be set up: ${answer.status}`);
    }
    return new Asker(origin, cookie, health.version);
  }

  private async post(path: string, body: unknown): Promise<Response> {
    const answer = await fetch(`${this.origin}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: this.cookie, origin: this.origin },
      body: JSON.stringify(body),
    });
    if (!answer.ok) {
      throw new Error(`${path} answered ${answer.status}: ${await answer.text()}`);
    }
    return answer;
  }

  async createDiagram(document: DiagramDocument): Promise<void> {
    await this.post("/api/diagrams", document);
  }

  async ask(
    document: DiagramDocument,
    request: FixedRequest,
    providerHost: string,
  ): Promise<AnswerEvent[]> {
    const selectedTables = request.selectedTables ?? [];
    const answer = await this.post(`/api/diagrams/${document.id}/assistant/answers`, {
      provider_host: providerHost,
      revision: 1,
      messages: [{ author: "person", text: request.text }],
      selected_table_ids: document.schema.tables
        .filter((table) => selectedTables.includes(table.name))
        .map((table) => table.id),
    });
    return readEvents(await answer.text());
  }

  /** Applies a suggestion as an editor does, as one batch over the live connection. */
  applySuggestion(diagramId: string, operations: unknown): Promise<void> {
    const batchId = Bun.randomUUIDv7();
    const address = `${this.origin.replace("http", "ws")}/api/diagrams/${diagramId}/live`;
    const socket = new WebSocket(address, {
      headers: { cookie: this.cookie, origin: this.origin },
    });
    const send = (message: unknown) => socket.send(JSON.stringify(message));
    return new Promise<void>((resolveApplied, reject) => {
      const timer = setTimeout(
        () => reject(new Error("the server did not confirm the changes")),
        applyTimeoutMilliseconds,
      );
      const settle = (problem: string | null) => {
        clearTimeout(timer);
        if (problem === null) {
          resolveApplied();
        } else {
          reject(new Error(problem));
        }
      };
      socket.onopen = () => send({ type: "join", revision: 1, app_version: this.appVersion });
      socket.onclose = () => settle("the live connection was closed");
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as Record<string, unknown>;
        if (message.type === "joined") {
          send({
            type: "batch",
            batch_id: batchId,
            base_revision: 1,
            created_ids: [],
            operations,
          });
        } else if (message.type === "batch" && message.batch_id === batchId) {
          settle(null);
        } else if (message.type === "refused" || message.type === "reload_needed") {
          settle(String(message.message ?? message.type));
        }
      };
    }).finally(() => socket.close());
  }

  async readDocument(diagramId: string): Promise<unknown> {
    const answer = await fetch(`${this.origin}/api/diagrams/${diagramId}`, {
      headers: { cookie: this.cookie },
    });
    return ((await answer.json()) as { document: unknown }).document;
  }
}

function eventsOf(result: RequestResult, type: string): AnswerEvent[] {
  return result.events.filter((event) => event.type === type);
}

function findingsOf(result: RequestResult): Finding[] {
  return eventsOf(result, "findings").flatMap((event) => event.findings as Finding[]);
}

function leftOutReasons(result: RequestResult): string[] {
  return eventsOf(result, "left_out").flatMap((event) => event.reasons as string[]);
}

/** How the answer ended, in a few words. */
function endOf(result: RequestResult): string {
  const failure = eventsOf(result, "failed")[0];
  if (failure !== undefined) {
    return String(failure.code);
  }
  if (eventsOf(result, "cut_off").length > 0) {
    return "cut off";
  }
  return eventsOf(result, "ended").length > 0 ? "whole" : "broke off";
}

/** The answer for a person to read. */
export function writeAnswer(result: RequestResult): string {
  const text = eventsOf(result, "text")
    .map((event) => event.text)
    .join("");
  const findings = findingsOf(result).map((finding) => `- ${finding.title}: ${finding.reason}`);
  const reasons = leftOutReasons(result).map((reason) => `- ${reason}`);
  const sections = [
    `# ${result.name}`,
    `> ${result.text}`,
    text,
    ...(findings.length > 0 ? ["## Findings", findings.join("\n")] : []),
    ...(reasons.length > 0 ? ["## Left out", reasons.join("\n")] : []),
    ...(result.applyProblem === null ? [] : ["## Not applied", result.applyProblem]),
    `Ended: ${endOf(result)}`,
  ];
  return `${sections.join("\n\n")}\n`;
}

/** The table of all requests, with how many patches were refused at the first try. */
export function writeSummary(model: string, results: RequestResult[]): string {
  const rows = results.map((result) => {
    const suggestion = eventsOf(result, "suggestion")[0];
    const { sent, refused, refusedAtFirstTry } = result.patches;
    return [
      result.name,
      sent,
      refusedAtFirstTry,
      refused,
      leftOutReasons(result).length,
      suggestion?.added_table_count ?? 0,
      findingsOf(result).length,
      result.applyProblem === null ? endOf(result) : `${endOf(result)}, not applied`,
      result.seconds.toFixed(1),
    ];
  });
  const total = (count: (patches: PatchCounts) => number) =>
    results.reduce((sum, result) => sum + count(result.patches), 0);
  const headings = [
    "Request",
    "Patches",
    "Refused at the first try",
    "Refused in all",
    "Left out",
    "Tables added",
    "Findings",
    "Ended",
    "Seconds",
  ];
  const lines = [headings, headings.map(() => "---"), ...rows].map(
    (cells) => `| ${cells.join(" | ")} |`,
  );
  return [
    `# The assistant with ${model}`,
    lines.join("\n"),
    `${total((patches) => patches.refusedAtFirstTry)} of ${total((patches) => patches.sent)} ` +
      "patches were refused at the first try.",
    "Read each answer and open each `after.dbts.json`: look for wrong keys, missing relationships " +
      "and invented tables.\n",
  ].join("\n\n");
}

/** Asks one request about a diagram of its own and writes its folder. */
async function tryRequest(
  asker: Asker,
  request: FixedRequest,
  recorder: ReturnType<typeof startProviderRecorder>,
  folder: string,
): Promise<RequestResult> {
  const document = { ...request.readDocument(), id: Bun.randomUUIDv7() };
  mkdirSync(folder, { recursive: true });
  const writeJson = (fileName: string, value: unknown) =>
    writeFileSync(join(folder, fileName), `${JSON.stringify(value, null, 2)}\n`);
  writeJson("before.dbts.json", document);
  await asker.createDiagram(document);

  const startedAt = performance.now();
  const events = await asker.ask(document, request, new URL(recorder.address).host);
  const seconds = (performance.now() - startedAt) / 1000;
  const conversation = recorder.takeConversation() ?? [];
  writeJson("events.json", events);
  writeJson("conversation.json", conversation);

  const result: RequestResult = {
    name: request.name,
    text: request.text,
    events,
    patches: countPatches(conversation),
    seconds,
    applyProblem: null,
  };
  const suggestion = events.find((event) => event.type === "suggestion");
  if (suggestion !== undefined) {
    try {
      await asker.applySuggestion(document.id, suggestion.ops);
      writeJson("after.dbts.json", await asker.readDocument(document.id));
    } catch (error) {
      result.applyProblem = error instanceof Error ? error.message : String(error);
    }
  }
  writeFileSync(join(folder, "answer.md"), writeAnswer(result));
  return result;
}

/** Asks all requests, one after the other, and writes the summary. */
async function tryProvider(
  providerAddress: string,
  model: string,
  outputFolder: string,
): Promise<void> {
  const dataFolder = mkdtempSync(join(tmpdir(), "try-real-provider-"));
  const recorder = startProviderRecorder(providerAddress);
  try {
    const server = await startServer(recorder.address, dataFolder);
    try {
      const asker = await Asker.setUp(server.origin);
      const results: RequestResult[] = [];
      for (const [position, request] of fixedRequests.entries()) {
        const number = String(position + 1).padStart(2, "0");
        const folder = join(outputFolder, `${number}-${request.name}`);
        const result = await tryRequest(asker, request, recorder, folder);
        results.push(result);
        // After each one, so that what was paid for is there when a later one breaks.
        writeFileSync(join(outputFolder, "summary.md"), writeSummary(model, results));
        console.log(`${number} ${request.name}: ${endOf(result)}, ${result.seconds.toFixed(1)} s`);
      }
    } finally {
      await server.stop();
    }
  } finally {
    await recorder.stop();
    rmSync(dataFolder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const [outputArgument] = process.argv.slice(2);
  const providerAddress = process.env.DBTABLESKETCH_ASSISTANT_ADDRESS;
  const model = process.env.DBTABLESKETCH_ASSISTANT_MODEL;
  if (!outputArgument || !providerAddress || !model) {
    console.error(
      "Usage: DBTABLESKETCH_ASSISTANT_ADDRESS=... DBTABLESKETCH_ASSISTANT_MODEL=... " +
        "bun scripts/assistant/try-real-provider.ts <output folder>\n" +
        "The first lines of the script name every setting.",
    );
    process.exit(2);
  }
  const outputFolder = resolve(outputArgument);
  if (existsSync(outputFolder) && readdirSync(outputFolder).length > 0) {
    console.error(`${outputFolder} is not empty. Name a new folder.`);
    process.exit(2);
  }
  await tryProvider(providerAddress, model, outputFolder);
  console.log(`Written to ${outputFolder}`);
}
