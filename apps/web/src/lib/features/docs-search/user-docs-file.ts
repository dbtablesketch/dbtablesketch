// Reads the file of the user docs, which the build puts beside the app's other files with a hash in
// its name (NV-12.1). `vite.config.ts` writes it.
import type { UserDocs } from "./user-docs.ts";
import userDocsAddress from "./user-docs.generated.json?url";

/** Fetches the docs of this version of the app. Rejects when the file cannot be loaded. */
export async function fetchUserDocs(): Promise<UserDocs> {
  const response = await fetch(userDocsAddress);
  if (!response.ok) {
    throw new Error(`The user docs could not be loaded (${response.status}).`);
  }
  return (await response.json()) as UserDocs;
}
