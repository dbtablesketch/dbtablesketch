import { expect, test } from "bun:test";

import { searchPages } from "../search-pages/search-pages";
import { countedPageName } from "./counted-page-name";

const docsPaths = ["getting-started", "editor/tables"];

test("WS-11.4 a page of the website is counted by its name, with or without its last slash", () => {
  expect(countedPageName("/", docsPaths)).toBe("home");
  expect(countedPageName("/changelog", docsPaths)).toBe("changelog");
  expect(countedPageName("/privacy/", docsPaths)).toBe("privacy");
  expect(countedPageName("/docs", docsPaths)).toBe("docs");
  expect(countedPageName("/docs/editor/tables/", docsPaths)).toBe("docs: editor/tables");
});

test("WS-11.4 every search page has a name to be counted by", () => {
  for (const { path } of searchPages) {
    expect(countedPageName(path, docsPaths), path).not.toBe("page not found");
  }
});

test("WS-11.4 a path the website does not have is never sent", () => {
  for (const path of ["/my-secret/", "/docs/my-secret/", "/app/", "/app/d/my-secret", "/404"]) {
    expect(countedPageName(path, docsPaths), path).toBe("page not found");
  }
});
