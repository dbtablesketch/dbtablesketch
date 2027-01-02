import { describe, expect, test } from "bun:test";

import { docsPageInOtherVersion } from "./docs-version";

describe("docsPageInOtherVersion", () => {
  const otherDocsPages = ["/docs/", "/docs/editor/canvas/"];

  test("WS-04.3 a page both versions have keeps its address in the other one", () => {
    for (const page of ["/docs/", "/docs/editor/canvas/"]) {
      expect(docsPageInOtherVersion("/base", "stable", page, otherDocsPages)).toBe(
        `/base/next${page}`,
      );
      expect(docsPageInOtherVersion("/base/next", "beta", page, otherDocsPages)).toBe(
        `/base${page}`,
      );
    }
    expect(docsPageInOtherVersion("", "stable", "/docs/editor/canvas", otherDocsPages)).toBe(
      "/next/docs/editor/canvas/",
    );
  });

  test("WS-04.3 a heading goes with its page, and not to another one", () => {
    expect(
      docsPageInOtherVersion("/base", "stable", "/docs/editor/canvas/", otherDocsPages, "#zoom"),
    ).toBe("/base/next/docs/editor/canvas/#zoom");
    expect(docsPageInOtherVersion("/base", "stable", "/docs/old/", otherDocsPages, "#zoom")).toBe(
      "/base/next/docs/",
    );
  });

  test("WS-04.3 a page the other version lacks leads to its first docs page", () => {
    expect(docsPageInOtherVersion("/base/next", "beta", "/docs/new/", otherDocsPages)).toBe(
      "/base/docs/",
    );
    expect(docsPageInOtherVersion("/base", "stable", "/docs/old/", otherDocsPages)).toBe(
      "/base/next/docs/",
    );
  });
});
