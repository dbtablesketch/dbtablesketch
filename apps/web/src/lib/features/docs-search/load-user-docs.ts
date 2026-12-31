// Keeps the user docs once they are loaded, for every search in this page (NV-12.4).
import type { UserDocs } from "./user-docs.ts";
import { fetchUserDocs } from "./user-docs-file.ts";

let userDocs: Promise<UserDocs> | null = null;

/** The docs, fetched once. Rejects when the file cannot be loaded; the next call asks again. */
export function loadUserDocs(): Promise<UserDocs> {
  userDocs ??= fetchUserDocs().catch((problem: unknown) => {
    userDocs = null;
    throw problem;
  });
  return userDocs;
}
