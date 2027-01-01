import { describe, expect, test } from "bun:test";

import { stablePageAddress } from "./stable-page";

describe("stablePageAddress", () => {
  const stableDocsPages = ["/docs/", "/docs/editor/canvas/"];

  test("WS-04.1 a page both versions have leads to the same address in the stable site", () => {
    const sharedPages = ["/", "/changelog/", "/download/", "/sponsor/", "/privacy/"];
    for (const page of [...sharedPages, ...stableDocsPages]) {
      expect(stablePageAddress("/base/next", page, stableDocsPages)).toBe(`/base${page}`);
    }
    expect(stablePageAddress("/base/next", "/docs/editor/canvas", stableDocsPages)).toBe(
      "/base/docs/editor/canvas/",
    );
  });

  test("WS-04.1 a page only the beta has leads to the stable site's first page", () => {
    expect(stablePageAddress("/base/next", "/docs/editor/new/", stableDocsPages)).toBe("/base/");
    expect(stablePageAddress("/next", "/docs/editor/new/", stableDocsPages)).toBe("/");
  });
});
