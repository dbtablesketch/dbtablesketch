// The repository's GitHub stars in the site's header. The build asks GitHub once
// (scripts/fetch-star-count.ts), so a visitor's browser never does (WS-02.2), and every
// deployment of the site, one started by hand too, brings the count up to date.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The file the build writes, from the website's folder: a number, or null when unknown. */
export const starCountFile = join("lib", "community", "star-count.generated.json");

/** The count the build read; null when GitHub did not answer or before the step ran. */
export function loadStarCount(): number | null {
  const filePath = join(process.cwd(), starCountFile);
  if (!existsSync(filePath)) {
    return null;
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as number | null;
}
