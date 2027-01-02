// The PDF's font files for the tests, read from their packages instead of fetched.
import { readFileSync } from "node:fs";

const fontsFolder = new URL("../../../../../node_modules/@fontsource/", import.meta.url);

export async function readFontFromPackage(fileName: string): Promise<Uint8Array<ArrayBuffer>> {
  const family = ["ibm-plex-sans", "ibm-plex-mono", "noto-sans-math"].find((name) =>
    fileName.startsWith(name),
  );
  return new Uint8Array(readFileSync(new URL(`${family}/files/${fileName}.woff`, fontsFolder)));
}
