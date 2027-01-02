// Where a visitor of a server draws from a page that is open without signing in: a tools page or a
// snapshot (IM-12.3, PG-07.5).
import { messages } from "#lib/i18n/en.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { PlaygroundClient } from "#lib/server-api/playground-client.ts";
import { createPlaygroundPlace, type DiagramPlace } from "#lib/storage/diagram-place.ts";

import { readToolVisitor } from "./tool-visitor.ts";

/** `serverPlace` signed in, else the playground; null while it is closed, to sign in first. */
export async function placeOfVisitor(serverPlace: DiagramPlace): Promise<DiagramPlace | null> {
  const playgroundClient = new PlaygroundClient(messages.accountPages);
  const visitor = await readToolVisitor(new AuthClient(messages.accountPages), playgroundClient);
  if (visitor === "needs_sign_in") {
    return null;
  }
  return visitor === "signed_in"
    ? serverPlace
    : createPlaygroundPlace(() => playgroundClient.readTableCap());
}
