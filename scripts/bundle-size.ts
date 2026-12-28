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
// The build for a server has the Discussions panel (DS-10.6), which has a budget of its own: its
// scripts with the Markdown parser and the requests, loaded when its tab is first shown. A static
// build with any trace of it fails (DS-07.6).
//
//     (cd apps/web && bunx --bun vite build)
//     bun scripts/bundle-size.ts   # measures apps/web/build, exits 1 over any budget
//     (cd apps/web && bun run build:server)
//     bun scripts/bundle-size.ts --server   # measures the Discussions panel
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
 * The start page's route node: the router's dictionary in the app entry maps "/" to its node
 * number (`"/":[2]`), and the node is `_app/immutable/nodes/<number>.<hash>.js`.
 */
function startPageNode(buildFolder: string, firstLoadScripts: string[]): string {
  const appEntry = firstLoadScripts.find((scriptPath) =>
    /_app\/immutable\/entry\/app\.[^/]+\.js$/.test(scriptPath),
  );
  if (appEntry === undefined) {
    throw new Error("index.html loads no app entry (_app/immutable/entry/app.*.js)");
  }
  const appEntryText = readFileSync(join(buildFolder, appEntry), "utf8");
  const startRoute = appEntryText.match(/["']\/["']\s*:\s*\[\s*~?(\d+)/);
  if (startRoute === null) {
    throw new Error(`${appEntry} has no route for "/" in its dictionary`);
  }
  const nodesFolder = join(buildFolder, immutableFolder, "nodes");
  // `.js` only: a build with source maps has the node's `.js.map` beside it.
  const nodeFile = readdirSync(nodesFolder).find(
    (fileName) => fileName.startsWith(`${startRoute[1]}.`) && fileName.endsWith(".js"),
  );
  if (nodeFile === undefined) {
    throw new Error(`The start page's node ${startRoute[1]} is missing from ${nodesFolder}`);
  }
  return join(immutableFolder, "nodes", nodeFile);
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
function pageScriptsOf(buildFolder: string, allScripts: string[]): Set<string> {
  return withStaticImports(
    buildFolder,
    allScripts.filter((scriptPath) => /_app\/immutable\/(entry|nodes)\//.test(scriptPath)),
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
    startPageNode(buildFolder, indexScripts),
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

/** What only the Discussions panel, its requests and its Markdown parser have in their scripts. */
const discussionsPanelMarks = {
  panel: "data-discussions-panel",
  requests: "/discussions`",
  parser: "thematicBreak",
};

function scriptsWith(buildFolder: string, allScripts: string[], mark: string): string[] {
  return allScripts.filter((scriptPath) =>
    readFileSync(join(buildFolder, scriptPath), "utf8").includes(mark),
  );
}

/**
 * The Discussions panel of a build for a server, gzip: its scripts and what they import, without what
 * a page loads anyway. Fails for a build that has no panel or loads a part of it with a page.
 */
export function discussionsPanelGzipBytes(buildFolder: string): number {
  const allScripts = allScriptsOf(buildFolder);
  const pageScripts = pageScriptsOf(buildFolder, allScripts);
  const panelScripts: string[] = [];
  for (const [partName, mark] of Object.entries(discussionsPanelMarks)) {
    const markedScripts = scriptsWith(buildFolder, allScripts, mark);
    if (markedScripts.length === 0) {
      throw new Error(`No script of the build has the Discussions panel's ${partName} (${mark})`);
    }
    const loadedByPage = markedScripts.find((scriptPath) => pageScripts.has(scriptPath));
    if (loadedByPage !== undefined) {
      throw new Error(
        `${loadedByPage} has the Discussions panel's ${partName} and is loaded with a page (DS-10.6)`,
      );
    }
    panelScripts.push(...markedScripts);
  }
  return [...withStaticImports(buildFolder, panelScripts)]
    .filter((scriptPath) => !pageScripts.has(scriptPath))
    .reduce((bytes, scriptPath) => bytes + gzipBytes(buildFolder, scriptPath), 0);
}

/** The Discussions panel over its budget as one line; empty within it. */
export function discussionsPanelSizeProblems(
  panelGzipBytes: number,
  budgetBytes: number,
): string[] {
  return panelGzipBytes > budgetBytes
    ? [`Discussions panel: ${panelGzipBytes} bytes gzip, over its budget of ${budgetBytes} bytes`]
    : [];
}

/** One line per script of a static build that has a part of the panel; empty when none has (DS-07.6). */
export function discussionsPanelTraces(buildFolder: string): string[] {
  const allScripts = allScriptsOf(buildFolder);
  return Object.entries(discussionsPanelMarks).flatMap(([partName, mark]) =>
    scriptsWith(buildFolder, allScripts, mark).map(
      (scriptPath) => `${scriptPath}: the static build has the Discussions panel's ${partName}`,
    ),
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
    bundle: BundleBudget & { discussionsPanelGzipBytes: number };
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
    const panelGzipBytes = discussionsPanelGzipBytes(buildFolder);
    const budgetBytes = budgets.bundle.discussionsPanelGzipBytes;
    console.log(`Discussions panel: ${panelGzipBytes} bytes gzip (budget ${budgetBytes})`);
    const panelProblems = discussionsPanelSizeProblems(panelGzipBytes, budgetBytes);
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
    ...discussionsPanelTraces(buildFolder),
  ];
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
}
