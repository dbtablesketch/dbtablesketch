// A server started from its file as the docs say, in a terminal of its own, and stopped with Ctrl+C
// (binaries-page.ts, file-to-docker.ts).
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { serverUrl } from "./backup-page";

const healthyWithinMilliseconds = 30_000;
const stoppedWithinMilliseconds = 30_000;
const isWindows = process.platform === "win32";

/** The job's variables without the server's own, so it runs with what the page gives it alone. */
export function environmentWithoutSettings(
  environment: Record<string, string | undefined> = process.env,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(environment).filter(([name]) => !name.startsWith("DBTABLESKETCH_")),
  );
}

/** The program and its arguments in a line such as `./dbtablesketch --config settings.toml`. */
export function programOfLine(line: string): { fileName: string; programArguments: string[] } {
  const [program = "", ...programArguments] = line.trim().split(/\s+/);
  const fileName = /^\.[\\/](dbtablesketch(?:\.exe)?)$/.exec(program)?.[1];
  if (fileName === undefined) {
    throw new Error(`"${line}" does not start the server's file in the current folder.`);
  }
  return { fileName, programArguments };
}

export class PageServer {
  private constructor(
    private readonly starter: Bun.Subprocess<"pipe">,
    private readonly logFolder: string,
    private readonly address: string,
  ) {}

  /** Runs the page's line in the folder and waits until the server answers at the address. */
  static async start(line: string, folder: string, address = serverUrl): Promise<PageServer> {
    const isTaken = await fetch(address, { signal: AbortSignal.timeout(2_000) }).then(
      () => true,
      () => false,
    );
    if (isTaken) {
      throw new Error(`Something answers at ${address} before the server is started.`);
    }
    const { fileName, programArguments } = programOfLine(line);
    const programPath = join(folder, fileName);
    const logFolder = mkdtempSync(join(tmpdir(), "dbtablesketch-log-"));
    const starter = isWindows
      ? Bun.spawn(
          [
            ...["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass"],
            ...["-File", join(import.meta.dir, "run-until-ctrl-c.ps1")],
            ...["-ProgramPath", programPath, "-WorkingFolder", folder, "-LogFolder", logFolder],
            ...(programArguments.length > 0
              ? [`-ProgramArguments:${programArguments.join(" ")}`]
              : []),
          ],
          {
            env: environmentWithoutSettings(),
            stdin: "pipe",
            stdout: "inherit",
            stderr: "inherit",
          },
        )
      : Bun.spawn([programPath, ...programArguments], {
          cwd: folder,
          env: environmentWithoutSettings(),
          stdin: "pipe",
          stdout: Bun.file(join(logFolder, "output.log")),
          stderr: Bun.file(join(logFolder, "errors.log")),
        });
    const server = new PageServer(starter, logFolder, address);
    try {
      await server.waitUntilHealthy();
    } catch (error) {
      await server.kill();
      throw new Error(`${(error as Error).message}\n${server.logText()}`, { cause: error });
    }
    return server;
  }

  private async waitUntilHealthy(): Promise<void> {
    const startedAt = Date.now();
    while (Date.now() - startedAt < healthyWithinMilliseconds) {
      if (this.starter.exitCode !== null) {
        throw new Error(`The server ended with code ${this.starter.exitCode} before it answered.`);
      }
      const response = await fetch(`${this.address}/api/health`, {
        signal: AbortSignal.timeout(2_000),
      }).catch(() => null);
      if (response?.status === 200) {
        return;
      }
      await Bun.sleep(100);
    }
    throw new Error(
      `The server does not answer at ${this.address} within ${healthyWithinMilliseconds / 1000} seconds.`,
    );
  }

  /** Presses Ctrl+C and waits for the end: the server has to finish by itself, with code 0. */
  async pressCtrlC(): Promise<void> {
    if (isWindows) {
      this.starter.stdin.write("\n");
      await this.starter.stdin.end();
    } else {
      this.starter.kill("SIGINT");
    }
    const hasEnded = await Promise.race([
      this.starter.exited.then(() => true),
      Bun.sleep(stoppedWithinMilliseconds).then(() => false),
    ]);
    if (!hasEnded) {
      await this.kill();
      throw new Error(
        `The server runs on ${stoppedWithinMilliseconds / 1000} seconds after Ctrl+C.\n${this.logText()}`,
      );
    }
    const exitCode = isWindows ? this.readWritten("exit-code.txt") : String(this.starter.exitCode);
    if (exitCode !== "0" || !this.logText().includes("shutting down")) {
      throw new Error(`The server ended with "${exitCode}" after Ctrl+C.\n${this.logText()}`);
    }
  }

  /** Ends it at once, for when a check has failed. */
  async kill(): Promise<void> {
    const processId = this.readWritten("process-id.txt");
    if (isWindows && processId !== "") {
      Bun.spawnSync(["taskkill", "/F", "/PID", processId], { stdout: "ignore", stderr: "ignore" });
    }
    this.starter.kill("SIGKILL");
    await this.starter.exited;
  }

  logText(): string {
    return ["output.log", "errors.log", "ctrl-c.log"]
      .map((fileName) => this.readWritten(fileName))
      .join("\n");
  }

  private readWritten(fileName: string): string {
    const path = join(this.logFolder, fileName);
    return existsSync(path) ? readFileSync(path, "utf8").trim() : "";
  }
}
