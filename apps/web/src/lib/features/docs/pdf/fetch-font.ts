// The PDF's fonts from where the build puts them, for the workers that write one.
import { fontAddresses } from "./font-addresses.ts";

export async function fetchFont(fileName: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(fontAddresses[fileName] ?? "");
  if (!response.ok) {
    throw new Error(`The font ${fileName} could not be loaded`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
