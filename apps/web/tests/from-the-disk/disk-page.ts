// The pages of the measurement: a small HTML file with a policy that allows its one script by its
// hash, as a diagram's HTML file will have (EX-14.6).
import { createHash } from "node:crypto";

function hashOf(script: string): string {
  return `'sha256-${createHash("sha256").update(script, "utf8").digest("base64")}'`;
}

/** A page whose policy allows `script` alone; `otherScript` is there to be refused. */
export function pageWithPolicy(script: string, otherScript = ""): string {
  const policy = `default-src 'none'; script-src ${hashOf(script)}; base-uri 'none'; form-action 'none'`;
  return [
    "<!doctype html>",
    '<html lang="en"><head>',
    `<meta http-equiv="Content-Security-Policy" content="${policy}">`,
    '<meta charset="utf-8"><title>From the disk</title></head>',
    '<body><p id="result">No script ran</p>',
    otherScript === "" ? "" : `<script>${otherScript}</script>`,
    `<script>${script}</script>`,
    "</body></html>",
  ].join("\n");
}
