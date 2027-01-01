import { expect, test } from "bun:test";

import type { Node } from "fumadocs-core/page-tree";

import { pageAddress } from "../site-address";
import { docsBreadcrumbData } from "../structured-data";
import { docsTrail } from "./docs-trail";

const children: Node[] = [
  { type: "page", name: "Introduction", url: "/docs" },
  { type: "page", name: "Getting started", url: "/docs/getting-started" },
  {
    type: "folder",
    name: "Editor",
    children: [
      { type: "page", name: "Canvas", url: "/docs/editor/canvas" },
      { type: "page", name: "Import", url: "/docs/editor/import" },
    ],
  },
];

test("a docs page's trail goes through its folder, which its first page stands for", () => {
  expect(docsTrail("/docs/editor/import", { children })).toEqual([
    { name: "DBTableSketch", path: "/" },
    { name: "Docs", path: "/docs" },
    { name: "Editor", path: "/docs/editor/canvas" },
    { name: "Import", path: "/docs/editor/import" },
  ]);
});

test("the docs' first page and a page without a folder have a shorter trail", () => {
  const namesTo = (path: string) => docsTrail(path, { children }).map(({ name }) => name);
  expect(namesTo("/docs")).toEqual(["DBTableSketch", "Docs"]);
  expect(namesTo("/docs/getting-started")).toEqual(["DBTableSketch", "Docs", "Getting started"]);
});

test("the trail's structured data counts from one, with the address of each step", () => {
  const data = docsBreadcrumbData(docsTrail("/docs/editor/import", { children }));
  expect(data.itemListElement.map(({ position }) => position)).toEqual([1, 2, 3, 4]);
  expect(data.itemListElement.at(-1)).toMatchObject({
    name: "Import",
    item: pageAddress("/docs/editor/import"),
  });
});
