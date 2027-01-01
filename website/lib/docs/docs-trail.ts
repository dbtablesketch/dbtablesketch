// The way to a docs page through the sidebar's folders, for search engines (structured-data.ts).
import type { Folder, Node, Root } from "fumadocs-core/page-tree";

export type DocsTrailStep = {
  name: string;
  /** From the site's root: `/docs/editor/import`. */
  path: string;
};

/** The first page in a folder, which stands for the folder: the folders have no page of their own. */
function firstPagePath(folder: Folder): string | null {
  if (folder.index !== undefined) {
    return folder.index.url;
  }
  for (const node of folder.children) {
    const path =
      node.type === "page" ? node.url : node.type === "folder" ? firstPagePath(node) : null;
    if (path !== null) {
      return path;
    }
  }
  return null;
}

function stepsTo(pagePath: string, nodes: readonly Node[]): DocsTrailStep[] | null {
  for (const node of nodes) {
    if (node.type === "page" && node.url === pagePath) {
      return [{ name: String(node.name), path: node.url }];
    }
    if (node.type === "folder") {
      const steps = stepsTo(pagePath, [
        ...(node.index === undefined ? [] : [node.index]),
        ...node.children,
      ]);
      const folderPath = firstPagePath(node);
      if (steps !== null && folderPath !== null) {
        return [{ name: String(node.name), path: folderPath }, ...steps];
      }
    }
  }
  return null;
}

/** From the site's start page to the docs page at this path: site, docs, folder, page. */
export function docsTrail(pagePath: string, pageTree: Pick<Root, "children">): DocsTrailStep[] {
  const start = [
    { name: "DBTableSketch", path: "/" },
    { name: "Docs", path: "/docs" },
  ];
  return pagePath === "/docs" ? start : [...start, ...(stepsTo(pagePath, pageTree.children) ?? [])];
}
