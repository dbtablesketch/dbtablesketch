// What is said about files the system handed to the installed app (PG-18.7), loaded with them.
export const launchedFilesMessages = {
  notOpened: (fileCount: number) =>
    fileCount === 1 ? "One file was not opened" : `${fileCount} files were not opened`,
  notOpenedHint: (fileNames: readonly string[]) =>
    `Your browser blocked the new window for ${fileNames.join(", ")}. Open it with File > Open, or allow pop-ups for this page.`,
};
