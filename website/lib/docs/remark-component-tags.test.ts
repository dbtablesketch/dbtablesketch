import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  componentTagName,
  docsComponentNames,
  type MarkdownNode,
  remarkComponentTags,
} from "./remark-component-tags";

const repositoryWikiFolder = join(import.meta.dir, "..", "..", "..", "docs", "wiki");

describe("component tags in docs Markdown", () => {
  test("WS-05.2 a line holding only a known component's tag places that component", () => {
    expect(componentTagName("<InstallWithAi />")).toBe("InstallWithAi");
    expect(componentTagName("<InstallWithAi/>\n")).toBe("InstallWithAi");
    expect(componentTagName("<UnknownThing />")).toBeNull();
    expect(componentTagName("<div />")).toBeNull();
    expect(componentTagName("<InstallWithAi /> and text")).toBeNull();
  });

  test("WS-05.2 the plugin turns the tag's HTML node into the component and leaves other HTML", () => {
    const tree: MarkdownNode & { children: MarkdownNode[] } = {
      type: "root",
      children: [
        { type: "paragraph", children: [{ type: "text", value: "Text" }] },
        { type: "html", value: "<InstallWithAi />" },
        { type: "html", value: "<!-- a comment -->" },
      ],
    };
    remarkComponentTags()(tree);
    expect(tree.children[1]).toEqual({
      type: "mdxJsxFlowElement",
      name: "InstallWithAi",
      attributes: [],
      children: [],
    });
    expect(tree.children[2]).toEqual({ type: "html", value: "<!-- a comment -->" });
    expect(tree.children[0]).toEqual({
      type: "paragraph",
      children: [{ type: "text", value: "Text" }],
    });
  });

  test("WS-04.1 a component the website does not have fails the build and is named", () => {
    const tree: MarkdownNode = {
      type: "root",
      children: [{ type: "html", value: "<RemovedThing />" }],
    };
    expect(() => remarkComponentTags()(tree)).toThrow("<RemovedThing />");
  });

  test("WS-04.1 the website has every component that docs/wiki places", () => {
    const placedNames = readdirSync(repositoryWikiFolder, { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".md"))
      .flatMap((path) => readFileSync(join(repositoryWikiFolder, path), "utf8").split("\n"))
      .flatMap((line) => /^\s*<([A-Z][A-Za-z]*)\s*\/>\s*$/.exec(line)?.[1] ?? []);
    expect(placedNames).toContain("InstallWithAi");
    for (const name of placedNames) {
      expect(docsComponentNames as readonly string[]).toContain(name);
    }
  });
});
