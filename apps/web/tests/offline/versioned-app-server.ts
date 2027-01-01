// A site with the app for one test, which the test can switch to another build, let fail for some
// files, and stop, as if the network were gone. It answers as GitHub Pages does: the files of the
// build, kept by the browser for ten minutes, and for every other address under the app the
// website's 404 page, which sends the browser to the app with the address in `?route=`.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The website's own script (website/public/app-redirect.js), so a deep link works as it does there. */
const redirectScript = readFileSync(
  fileURLToPath(new URL("../../../../website/public/app-redirect.js", import.meta.url)),
  "utf8",
);

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** One request the server answered: its path without the query, and the answer's status. */
export type AnsweredRequest = { path: string; status: number };

/** How a file fails: with this status, or with a connection that ends before an answer. */
export type FileFailure = 503 | 404 | "broken connection";
/** The status in `requests` of a file whose connection broke. */
export const noAnswerStatus = 0;

export class VersionedAppServer {
  /** Every request since the server was made, over all its versions. */
  readonly requests: AnsweredRequest[] = [];
  #buildFolder = "";
  #failingFiles: RegExp | null = null;
  #failure: FileFailure = 503;
  #port = 0;
  #server: Server | null = null;
  readonly #basePath: string;

  /** A server for the app under this base path, such as `/dbtablesketch/app`. */
  constructor(basePath: string) {
    this.#basePath = basePath;
  }

  /** Where it answers, the same after a stop and another start. `localhost` may register a worker. */
  get origin(): string {
    return `http://localhost:${this.#port}`;
  }

  /** The app's address, with the slash at the end. */
  get appAddress(): string {
    return `${this.origin}${this.#basePath}/`;
  }

  /** Starts to answer with a build: the first time on a free port, later on the same one. */
  async start(buildFolder: string): Promise<void> {
    if (this.#server !== null) {
      throw new Error("The server runs already: use switchTo for another build");
    }
    this.switchTo(buildFolder);
    const server = createServer((request, response) => {
      this.#answer(new URL(request.url ?? "/", this.origin).pathname, response);
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.#port, "localhost", resolve);
    });
    this.#port = (server.address() as AddressInfo).port;
    this.#server = server;
  }

  /** Answers with another build from now on, as after a deploy. */
  switchTo(buildFolder: string): void {
    if (!existsSync(join(buildFolder, "index.html"))) {
      throw new Error(`No app in ${buildFolder}: run bun run build:offline-versions first`);
    }
    this.#buildFolder = buildFolder;
  }

  /** Fails every path the pattern matches, until it is called with `null`. */
  failFile(pattern: RegExp | null, failure: FileFailure = 503): void {
    this.#failingFiles = pattern;
    this.#failure = failure;
  }

  /** Ends the server and every connection to it: for the browser, the network is gone. */
  async stop(): Promise<void> {
    const server = this.#server;
    if (server === null) {
      return;
    }
    this.#server = null;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  #answer(path: string, response: ServerResponse): void {
    const answer = (status: number, headers: Record<string, string>, body: Buffer | string) => {
      this.requests.push({ path, status });
      response.writeHead(status, headers).end(body);
    };
    if (this.#failingFiles !== null && path.search(this.#failingFiles) !== -1) {
      if (this.#failure === "broken connection") {
        this.requests.push({ path, status: noAnswerStatus });
        response.destroy();
        return;
      }
      answer(this.#failure, { "Content-Type": "text/plain" }, "This file fails for the test");
      return;
    }
    if (path === this.#basePath) {
      answer(301, { Location: `${path}/` }, "");
      return;
    }
    const filePath = this.#fileOf(path);
    if (filePath === null) {
      const siteBasePath = this.#basePath.replace(/\/app$/, "");
      const notFoundPage = `<!doctype html><title>Page not found</title><script data-base-path="${siteBasePath}">${redirectScript}</script>`;
      answer(404, { "Content-Type": "text/html; charset=utf-8" }, notFoundPage);
      return;
    }
    const contentType = contentTypes[extname(filePath)] ?? "application/octet-stream";
    const headers = { "Content-Type": contentType, "Cache-Control": "max-age=600" };
    answer(200, headers, readFileSync(filePath));
  }

  /** The build's file for a path, or null when it has none. */
  #fileOf(path: string): string | null {
    if (!path.startsWith(`${this.#basePath}/`)) {
      return null;
    }
    const pathInApp = decodeURIComponent(path.slice(this.#basePath.length + 1));
    const filePath = normalize(
      join(this.#buildFolder, pathInApp === "" ? "index.html" : pathInApp),
    );
    const isInBuild = filePath.startsWith(normalize(this.#buildFolder) + sep);
    return isInBuild && existsSync(filePath) && statSync(filePath).isFile() ? filePath : null;
  }
}
