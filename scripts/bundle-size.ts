// Measures the built app's JavaScript (PF-03.1) and its WebAssembly modules (CR-04.10)
// against their budgets in performance-budgets.json (PF-03.2). All sizes are gzip at level 9.
// The JavaScript has three sizes, summed per file:
//
// - first load: what the browser fetches before the start page shows. That is every script
//   `index.html` loads, imports or preloads, plus the start page's own route node (the static
//   build's `index.html` is the fallback for every route, so it does not name it), followed
//   through their static imports, since SvelteKit's modulepreload list leaves some out.
// - code editor: CodeMirror, the DBML grammar and what else only they need, fetched when Code or
//   Split is first shown (CM-01.4).
// - total: every `.js` file under `_app/immutable/`, the core worker and lazy chunks included.
//
// The WebAssembly modules are `core_bg.<hash>.wasm`, `import_bg.<hash>.wasm`,
// `dbml_bg.<hash>.wasm` and `export_bg.<hash>.wasm` under `_app/immutable/assets/`, measured each,
// and the first two together. `live-core.wasm` is in the build for a server alone, so it is measured
// where `bun run build:wasm` wrote it, and a static build with any trace of it fails.
//
// The build for a server has the Discussions panel (DS-10.6), the assistant's (AI-01.7) and the Proposals
// panel (PR-02.5), each with a budget of its own: its scripts with the requests and, in the first two, the
// Markdown parser, loaded when its tab is first shown. A static build with any trace of them fails
// (DS-07.6, AI-01.4).
//
// The guided tour comes with its own page alone (NV-10.6): a build of either kind that loads a part of it
// with another page fails.
//
//     (cd apps/web && bunx --bun vite build)
//     bun scripts/bundle-size.ts   # measures apps/web/build, exits 1 over any budget
//     (cd apps/web && bun run build:server)
//     bun scripts/bundle-size.ts --server   # measures the panels of a server
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export type BundleSizes = {
  firstLoadGzipBytes: number;
  codeEditorGzipBytes: number;
  totalGzipBytes: number;
  /** The first load's files, relative to the build folder and sorted. */
  firstLoadFiles: string[];
};

export type BundleBudget = {
  firstLoadGzipBytes: number;
  codeEditorGzipBytes: number;
  totalGzipBytes: number;
};

const immutableFolder = join("_app", "immutable");

/** Every `_app/immutable/...js` path a text names, as the build folder's relative path. */
function immutableScriptsNamedIn(text: string): string[] {
  const scriptPaths = text.match(/[^"'`\s()]*_app\/immutable\/[^"'`\s()]+\.js/g) ?? [];
  return scriptPaths.map((scriptPath) => scriptPath.slice(scriptPath.indexOf("_app/")));
}

/** The files a module imports statically (`import ... from "x"`, `import "x"`, `export ... from "x"`). */
function staticImportsOf(buildFolder: string, scriptPath: string): string[] {
  const text = readFileSync(join(buildFolder, scriptPath), "utf8");
  const importPattern = /(?:\bfrom|\bimport)\s*["']([^"']+\.js)["']/g;
  const imports: string[] = [];
  for (const [, importSpecifier = ""] of text.matchAll(importPattern)) {
    const importedPath = relative(
      buildFolder,
      join(buildFolder, dirname(scriptPath), importSpecifier),
    );
    if (existsSync(join(buildFolder, importedPath))) {
      imports.push(importedPath);
    }
  }
  return imports;
}

/**
 * A route's own nodes, its page first and then its layouts but the root one: the router's dictionary in
 * the app entry maps the route to their numbers (`"/":[2]`, `"/tour":[30,[9]]`), and a node is
 * `_app/immutable/nodes/<number>.<hash>.js`.
 */
function routeNodes(buildFolder: string, scripts: string[], route: string): string[] {
  const appEntry = scripts.find((scriptPath) =>
    /_app\/immutable\/entry\/app\.[^/]+\.js$/.test(scriptPath),
  );
  if (appEntry === undefined) {
    throw new Error("index.html loads no app entry (_app/immutable/entry/app.*.js)");
  }
  const appEntryText = readFileSync(join(buildFolder, appEntry), "utf8");
  const [, pageNumber, layoutNumbers = ""] =
    appEntryText.match(
      new RegExp(`["']${route}["']\\s*:\\s*\\[\\s*~?(\\d+)(?:\\s*,\\s*\\[([^\\]]*)\\])?`),
    ) ?? [];
  if (pageNumber === undefined) {
    throw new Error(`${appEntry} has no route for "${route}" in its dictionary`);
  }
  const nodesFolder = join(buildFolder, immutableFolder, "nodes");
  // `.js` only: a build with source maps has the node's `.js.map` beside it.
  const nodeFiles = readdirSync(nodesFolder).filter((fileName) => fileName.endsWith(".js"));
  return [pageNumber, ...(layoutNumbers.match(/\d+/g) ?? [])].map((nodeNumber) => {
    const nodeFile = nodeFiles.find((fileName) => fileName.startsWith(`${nodeNumber}.`));
    if (nodeFile === undefined) {
      throw new Error(`The node ${nodeNumber} of "${route}" is missing from ${nodesFolder}`);
    }
    return join(immutableFolder, "nodes", nodeFile);
  });
}

/** The scripts and all they import statically, however deep. */
function withStaticImports(buildFolder: string, scripts: string[]): Set<string> {
  const loaded = new Set<string>();
  const waiting = [...scripts];
  while (waiting.length > 0) {
    const scriptPath = waiting.pop() as string;
    if (!loaded.has(scriptPath)) {
      loaded.add(scriptPath);
      waiting.push(...staticImportsOf(buildFolder, scriptPath));
    }
  }
  return loaded;
}

/** Every script of a build, relative to its folder. */
function allScriptsOf(buildFolder: string): string[] {
  return readdirSync(join(buildFolder, immutableFolder), { recursive: true })
    .map((entry) => join(immutableFolder, String(entry)))
    .filter((scriptPath) => scriptPath.endsWith(".js"));
}

/** What the pages load by themselves, before anything is opened in them. */
function pageScriptsOf(
  buildFolder: string,
  allScripts: string[],
  nodesLeftOut: string[] = [],
): Set<string> {
  return withStaticImports(
    buildFolder,
    allScripts.filter(
      (scriptPath) =>
        /_app\/immutable\/(entry|nodes)\//.test(scriptPath) && !nodesLeftOut.includes(scriptPath),
    ),
  );
}

/** A class name of CodeMirror's line numbers, which only its own code has. */
const codeEditorMark = "cm-lineNumbers";

/**
 * The code editor's own scripts: those with CodeMirror and what they import, without what a page
 * loads anyway. A page that has CodeMirror among its own scripts fails, since the editor is only
 * loaded when it is first shown.
 */
function codeEditorScripts(buildFolder: string, allScripts: string[]): string[] {
  const pageScripts = pageScriptsOf(buildFolder, allScripts);
  const markedScripts = allScripts.filter((scriptPath) =>
    readFileSync(join(buildFolder, scriptPath), "utf8").includes(codeEditorMark),
  );
  if (markedScripts.length === 0) {
    throw new Error(`No script of the build has the code editor (${codeEditorMark})`);
  }
  const loadedByPage = markedScripts.find((scriptPath) => pageScripts.has(scriptPath));
  if (loadedByPage !== undefined) {
    throw new Error(`${loadedByPage} has the code editor and is loaded with a page (CM-01.4)`);
  }
  return [...withStaticImports(buildFolder, markedScripts)].filter(
    (scriptPath) => !pageScripts.has(scriptPath),
  );
}

function gzipBytes(buildFolder: string, scriptPath: string): number {
  return Bun.gzipSync(readFileSync(join(buildFolder, scriptPath)), { level: 9 }).length;
}

/** The first-load, code editor and total JavaScript of a static SvelteKit build, gzip. */
export function bundleSizes(buildFolder: string): BundleSizes {
  const indexScripts = immutableScriptsNamedIn(
    readFileSync(join(buildFolder, "index.html"), "utf8"),
  ).filter((scriptPath) => existsSync(join(buildFolder, scriptPath)));
  const firstLoad = withStaticImports(buildFolder, [
    ...indexScripts,
    ...routeNodes(buildFolder, indexScripts, "/"),
  ]);
  const firstLoadFiles = [...firstLoad].sort();
  const allScripts = allScriptsOf(buildFolder);
  const sum = (scriptPaths: string[]) =>
    scriptPaths.reduce((bytes, scriptPath) => bytes + gzipBytes(buildFolder, scriptPath), 0);
  return {
    firstLoadGzipBytes: sum(firstLoadFiles),
    codeEditorGzipBytes: sum(codeEditorScripts(buildFolder, allScripts)),
    totalGzipBytes: sum(allScripts),
    firstLoadFiles,
  };
}

/** A panel that only the build for a server has, loaded when it is first shown. */
export type ServerPanel = {
  name: string;
  /** What only the panel, its requests and what else it needs have in their scripts. */
  marks: Record<string, string>;
  /** The criterion that keeps it out of what the pages load. */
  loadingCriterion: string;
};

const parserMark = "thematicBreak";

export const discussionsPanel: ServerPanel = {
  name: "Discussions panel",
  marks: { panel: "data-discussions-panel", requests: "/discussions`", parser: parserMark },
  loadingCriterion: "DS-10.6",
};

export const assistantPanel: ServerPanel = {
  name: "assistant's panel",
  marks: { panel: "data-assistant-panel", requests: "/assistant/answers`", parser: parserMark },
  loadingCriterion: "AI-01.7",
};

export const proposalsPanel: ServerPanel = {
  name: "Proposals panel",
  marks: {
    panel: "data-proposals-panel",
    requests: "/proposals`",
    state: "Nobody is signed in to read proposals.",
  },
  loadingCriterion: "PR-02.5",
};

function scriptsWith(buildFolder: string, allScripts: string[], mark: string): string[] {
  return allScripts.filter((scriptPath) =>
    readFileSync(join(buildFolder, scriptPath), "utf8").includes(mark),
  );
}

/**
 * A panel of a build for a server, gzip: its scripts and what they import, without what a page loads
 * anyway. Fails for a build that has no such panel or loads a part of it with a page.
 */
export function serverPanelGzipBytes(buildFolder: string, panel: ServerPanel): number {
  const allScripts = allScriptsOf(buildFolder);
  const pageScripts = pageScriptsOf(buildFolder, allScripts);
  const panelScripts: string[] = [];
  for (const [partName, mark] of Object.entries(panel.marks)) {
    const markedScripts = scriptsWith(buildFolder, allScripts, mark);
    if (markedScripts.length === 0) {
      throw new Error(`No script of the build has the ${panel.name}: ${partName} (${mark})`);
    }
    const loadedByPage = markedScripts.find((scriptPath) => pageScripts.has(scriptPath));
    if (loadedByPage !== undefined) {
      throw new Error(
        `${loadedByPage} has the ${panel.name}: ${partName}, and is loaded with a page (${panel.loadingCriterion})`,
      );
    }
    panelScripts.push(...markedScripts);
  }
  return [...withStaticImports(buildFolder, panelScripts)]
    .filter((scriptPath) => !pageScripts.has(scriptPath))
    .reduce((bytes, scriptPath) => bytes + gzipBytes(buildFolder, scriptPath), 0);
}

/** A panel over its budget as one line; empty within it. */
export function serverPanelSizeProblems(
  panel: ServerPanel,
  panelGzipBytes: number,
  budgetBytes: number,
): string[] {
  return panelGzipBytes > budgetBytes
    ? [`${panel.name}: ${panelGzipBytes} bytes gzip, over its budget of ${budgetBytes} bytes`]
    : [];
}

/** One line per script of a static build that has a part of a panel; empty when none has (DS-07.6, AI-01.4). */
export function serverPanelTraces(buildFolder: string, panel: ServerPanel): string[] {
  const allScripts = allScriptsOf(buildFolder);
  return Object.entries(panel.marks).flatMap(([partName, mark]) =>
    scriptsWith(buildFolder, allScripts, mark).map(
      (scriptPath) => `${scriptPath}: the static build has the ${panel.name}: ${partName}`,
    ),
  );
}

/** What only the guided tour has in its scripts: its steps, its words and the storage of its page. */
const guidedTourMarks: Record<string, string> = {
  steps: "data-tour-step",
  words: "Ready for your own diagram?",
  storage: "There is no store ",
};

/**
 * One line per script with a part of the guided tour that another page than `/tour` loads (NV-10.6); empty
 * when none does. Fails for a build without the tour, where the marks would say nothing.
 */
export function guidedTourProblems(buildFolder: string): string[] {
  const allScripts = allScriptsOf(buildFolder);
  const tourNodes = routeNodes(buildFolder, allScripts, "/tour");
  const otherPageScripts = pageScriptsOf(buildFolder, allScripts, tourNodes);
  return Object.entries(guidedTourMarks).flatMap(([partName, mark]) => {
    const markedScripts = scriptsWith(buildFolder, allScripts, mark);
    if (markedScripts.length === 0) {
      throw new Error(`No script of the build has the guided tour: ${partName} (${mark})`);
    }
    return markedScripts
      .filter((scriptPath) => otherPageScripts.has(scriptPath))
      .map(
        (scriptPath) =>
          `${scriptPath} has the guided tour: ${partName}, and is loaded with another page than /tour (NV-10.6)`,
      );
  });
}

/** What only the usage analytics have in their scripts: where Google's container is loaded from. */
const usageAnalyticsMark = "googletagmanager.com";

/**
 * One line per script with a part of the usage analytics (WS-11.1). Only a deploy's static build has
 * them, and what is measured here is none: a build for a server, or one without the IDs.
 */
export function usageAnalyticsTraces(buildFolder: string): string[] {
  return scriptsWith(buildFolder, allScriptsOf(buildFolder), usageAnalyticsMark).map(
    (scriptPath) => `${scriptPath}: the build has the usage analytics (WS-11.1)`,
  );
}

export type WasmSizes = {
  coreGzipBytes: number;
  importGzipBytes: number;
  /** `dbml.wasm`, fetched only when a DBML text is read. */
  dbmlGzipBytes: number;
  /** `export.wasm`, fetched at idle after `import.wasm`. */
  exportGzipBytes: number;
  /** `core.wasm` and `import.wasm` together. */
  totalGzipBytes: number;
};

export type WasmBudget = WasmSizes;

/** What only the build for a server has in its file names and its scripts. */
const liveCoreMark = "live-core";

/** The static build's files that are the core with live editing or name it (D26), sorted. */
export function liveCoreTraces(buildFolder: string): string[] {
  return readdirSync(buildFolder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(buildFolder, join(entry.parentPath, entry.name)))
    .filter(
      (filePath) =>
        filePath.includes(liveCoreMark) ||
        (/\.(js|html)$/.test(filePath) &&
          readFileSync(join(buildFolder, filePath), "utf8").includes(liveCoreMark)),
    )
    .sort();
}

/** One line per file of a static build that has the core of a server; empty when none has. */
export function liveCoreProblems(buildFolder: string): string[] {
  return liveCoreTraces(buildFolder).map(
    (filePath) => `${filePath}: the static build has the core with live editing`,
  );
}

/** `live-core.wasm` over its budget as one line; empty within it. */
export function liveCoreSizeProblems(liveCoreGzipBytes: number, budgetBytes: number): string[] {
  return liveCoreGzipBytes > budgetBytes
    ? [`live-core.wasm: ${liveCoreGzipBytes} bytes gzip, over its budget of ${budgetBytes} bytes`]
    : [];
}

/** The one module of a build whose file name starts with `<moduleName>_bg.` and ends in `.wasm`. */
function wasmModuleFile(buildFolder: string, moduleName: string): string {
  const assetsFolder = join(immutableFolder, "assets");
  const moduleFiles = readdirSync(join(buildFolder, assetsFolder)).filter(
    (fileName) => fileName.startsWith(`${moduleName}_bg.`) && fileName.endsWith(".wasm"),
  );
  if (moduleFiles.length !== 1) {
    throw new Error(
      `Expected one ${moduleName}_bg.*.wasm under ${join(buildFolder, assetsFolder)}, found ${moduleFiles.length}`,
    );
  }
  return join(assetsFolder, moduleFiles[0] as string);
}

/** The WebAssembly modules of a static build, gzip level 9, from _app/immutable/assets/. */
export function wasmSizes(buildFolder: string): WasmSizes {
  const coreGzipBytes = gzipBytes(buildFolder, wasmModuleFile(buildFolder, "core"));
  const importGzipBytes = gzipBytes(buildFolder, wasmModuleFile(buildFolder, "import"));
  return {
    coreGzipBytes,
    importGzipBytes,
    dbmlGzipBytes: gzipBytes(buildFolder, wasmModuleFile(buildFolder, "dbml")),
    exportGzipBytes: gzipBytes(buildFolder, wasmModuleFile(buildFolder, "export")),
    totalGzipBytes: coreGzipBytes + importGzipBytes,
  };
}

/** One line per budget the sizes exceed; empty within budget. */
export function wasmProblems(sizes: WasmSizes, budget: WasmBudget): string[] {
  const budgetLines: [string, keyof WasmSizes][] = [
    ["core.wasm", "coreGzipBytes"],
    ["import.wasm", "importGzipBytes"],
    ["dbml.wasm", "dbmlGzipBytes"],
    ["export.wasm", "exportGzipBytes"],
    ["WebAssembly total", "totalGzipBytes"],
  ];
  return budgetLines
    .filter(([, sizeName]) => sizes[sizeName] > budget[sizeName])
    .map(
      ([moduleLabel, sizeName]) =>
        `${moduleLabel}: ${sizes[sizeName]} bytes gzip, over its budget of ${budget[sizeName]} bytes`,
    );
}

/** One line per budget the sizes exceed; empty within budget. */
export function bundleProblems(sizes: BundleSizes, budget: BundleBudget): string[] {
  const problems: string[] = [];
  if (sizes.firstLoadGzipBytes > budget.firstLoadGzipBytes) {
    problems.push(
      `First load: ${sizes.firstLoadGzipBytes} bytes gzip, over its budget of ${budget.firstLoadGzipBytes} bytes`,
    );
  }
  if (sizes.codeEditorGzipBytes > budget.codeEditorGzipBytes) {
    problems.push(
      `Code editor: ${sizes.codeEditorGzipBytes} bytes gzip, over its budget of ${budget.codeEditorGzipBytes} bytes`,
    );
  }
  if (sizes.totalGzipBytes > budget.totalGzipBytes) {
    problems.push(
      `Total: ${sizes.totalGzipBytes} bytes gzip, over its budget of ${budget.totalGzipBytes} bytes`,
    );
  }
  return problems;
}

if (import.meta.main) {
  const repositoryFolder = join(import.meta.dir, "..");
  const budgets = JSON.parse(
    readFileSync(join(repositoryFolder, "performance-budgets.json"), "utf8"),
  ) as {
    bundle: BundleBudget & {
      discussionsPanelGzipBytes: number;
      assistantPanelGzipBytes: number;
      proposalsPanelGzipBytes: number;
    };
    wasm: WasmBudget & { liveCoreGzipBytes: number };
  };
  const buildFolder = join(repositoryFolder, "apps", "web", "build");
  if (!existsSync(join(buildFolder, "index.html"))) {
    console.error(
      `No app build at ${buildFolder}: run (cd apps/web && bunx --bun vite build) first`,
    );
    process.exit(1);
  }
  if (process.argv.includes("--server")) {
    const panelBudgets: [ServerPanel, number][] = [
      [discussionsPanel, budgets.bundle.discussionsPanelGzipBytes],
      [assistantPanel, budgets.bundle.assistantPanelGzipBytes],
      [proposalsPanel, budgets.bundle.proposalsPanelGzipBytes],
    ];
    const panelProblems = panelBudgets.flatMap(([panel, budgetBytes]) => {
      const panelGzipBytes = serverPanelGzipBytes(buildFolder, panel);
      console.log(`${panel.name}: ${panelGzipBytes} bytes gzip (budget ${budgetBytes})`);
      return serverPanelSizeProblems(panel, panelGzipBytes, budgetBytes);
    });
    panelProblems.push(...guidedTourProblems(buildFolder), ...usageAnalyticsTraces(buildFolder));
    if (panelProblems.length > 0) {
      console.error(panelProblems.join("\n"));
      process.exit(1);
    }
    process.exit(0);
  }
  const sizes = bundleSizes(buildFolder);
  console.log(
    `First load: ${sizes.firstLoadGzipBytes} bytes gzip (budget ${budgets.bundle.firstLoadGzipBytes})`,
  );
  console.log(`  ${sizes.firstLoadFiles.join("\n  ")}`);
  console.log(
    `Code editor: ${sizes.codeEditorGzipBytes} bytes gzip (budget ${budgets.bundle.codeEditorGzipBytes})`,
  );
  console.log(
    `Total: ${sizes.totalGzipBytes} bytes gzip (budget ${budgets.bundle.totalGzipBytes})`,
  );
  const modules = wasmSizes(buildFolder);
  console.log(
    `core.wasm: ${modules.coreGzipBytes} bytes gzip (budget ${budgets.wasm.coreGzipBytes})`,
  );
  console.log(
    `import.wasm: ${modules.importGzipBytes} bytes gzip (budget ${budgets.wasm.importGzipBytes})`,
  );
  console.log(
    `dbml.wasm: ${modules.dbmlGzipBytes} bytes gzip (budget ${budgets.wasm.dbmlGzipBytes})`,
  );
  console.log(
    `export.wasm: ${modules.exportGzipBytes} bytes gzip (budget ${budgets.wasm.exportGzipBytes})`,
  );
  console.log(
    `WebAssembly total: ${modules.totalGzipBytes} bytes gzip (budget ${budgets.wasm.totalGzipBytes})`,
  );
  const liveCoreFolder = join(repositoryFolder, "apps/web/src/lib/core/wasm-modules/live-core");
  const liveCoreGzipBytes = gzipBytes(liveCoreFolder, "live-core_bg.wasm");
  console.log(
    `live-core.wasm: ${liveCoreGzipBytes} bytes gzip (budget ${budgets.wasm.liveCoreGzipBytes})`,
  );
  const problems = [
    ...bundleProblems(sizes, budgets.bundle),
    ...wasmProblems(modules, budgets.wasm),
    ...liveCoreSizeProblems(liveCoreGzipBytes, budgets.wasm.liveCoreGzipBytes),
    ...liveCoreProblems(buildFolder),
    ...serverPanelTraces(buildFolder, discussionsPanel),
    ...serverPanelTraces(buildFolder, assistantPanel),
    ...serverPanelTraces(buildFolder, proposalsPanel),
    ...guidedTourProblems(buildFolder),
    ...usageAnalyticsTraces(buildFolder),
  ];
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
}
