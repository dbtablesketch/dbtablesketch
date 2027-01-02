// A downloaded zip read by a program of the system, as somebody who opens it does: `unzip` on Linux
// and macOS, and on Windows, which has none, the `tar` it brings along, which reads zips too.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const windowsTar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");

function readZip(unzipArguments: string[], windowsArguments: string[]): string {
  const [program, programArguments] =
    process.platform === "win32" ? [windowsTar, windowsArguments] : ["unzip", unzipArguments];
  return execFileSync(program, programArguments, { encoding: "utf8" });
}

/** The paths of the files in a zip. */
export const pathsInZip = (zipPath: string): string[] =>
  readZip(["-Z1", zipPath], ["-tf", zipPath]).trim().split(/\r?\n/);

/** The text of one file in a zip. */
export const textInZip = (zipPath: string, filePath: string): string =>
  readZip(["-p", zipPath, filePath], ["-xOf", zipPath, filePath]);

/** The text of every file in a zip, one after the other. */
export const wholeTextInZip = (zipPath: string): string =>
  readZip(["-p", zipPath], ["-xOf", zipPath]);
