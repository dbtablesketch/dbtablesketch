// The links from a search page into the app, in the docs' own form (docs/wiki/editor/links-and-tools.md).
import { driverOfDialect, encodeLinkText } from "@dbtablesketch/core-protocol/link-rules";

import type { SearchPageExample } from "./search-pages";

/** Opens the example as a new diagram, which nothing saves before the visitor does. */
export function exampleLink(
  appUrl: string,
  { format, dialect, text }: Pick<SearchPageExample, "format" | "dialect" | "text">,
): string {
  return `${appUrl}?driver=${driverOfDialect[dialect]}#${format}=${encodeLinkText(text)}`;
}

/**
 * A page inside the app. The host has a file for the app's first page alone and answers a deeper
 * address with "not found" before it leads on, so the way goes through `?route=` at once
 * (apps/web/src/app.html).
 */
export function appPageLink(appUrl: string, appPage: string): string {
  return `${appUrl}?route=${appPage}`;
}
