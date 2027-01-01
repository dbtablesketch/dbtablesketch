import { join } from "node:path";

import type { ExampleId } from "./example-ids";

/** A template's diagram file in a checkout. */
export function templateFilePath(checkoutFolder: string, id: ExampleId): string {
  return join(
    checkoutFolder,
    ...["apps", "web", "src", "lib", "features", "templates", "files"],
    `${id}.dbts.json`,
  );
}
