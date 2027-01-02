// How the service worker knows the files of its build (PG-18.3): vite.config.ts lists the written
// build and puts the list in front of the worker's code. SvelteKit's own list (`$app/manifest`)
// lacks the scripts of the app's Web Workers, the web app manifest and its icons.

/** The app's one page, and the service worker: the only file it does not keep. */
export const pageFile = "index.html";
export const serviceWorkerFile = "service-worker.js";

declare global {
  /** Only in the built service worker: every file it keeps, relative to the app's root. */
  var filesOfBuild: string[] | undefined;
}

/** The built worker's code with the list of the build's files, which may hold the worker too. */
export function withFilesOfBuild(workerCode: string, filePaths: readonly string[]): string {
  if (!filePaths.includes(pageFile)) {
    throw new Error(`The build has no ${pageFile} for the service worker to keep`);
  }
  const keptFilePaths = filePaths.filter((filePath) => filePath !== serviceWorkerFile).sort();
  return `globalThis.filesOfBuild = ${JSON.stringify(keptFilePaths)};\n${workerCode}`;
}
