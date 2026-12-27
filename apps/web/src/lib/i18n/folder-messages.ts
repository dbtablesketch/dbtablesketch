// The words of the dashboard's folders (DM-02), apart from `en.ts` since the static build needs them
// only for the design preview.
function countDiagrams(diagramCount: number): string {
  return diagramCount === 1 ? "1 diagram" : `${diagramCount} diagrams`;
}

export const folderMessages = {
  folders: "Folders",
  newFolder: "New folder",
  /** Every diagram of a team, whichever folder it is in (DM-02.4). */
  allTeamDiagrams: "All team diagrams",
  backToAll: "Back to all diagrams",
  folderActions: (folderName: string) => `Actions for the folder ${folderName}`,
  rename: "Rename",
  delete: "Delete",
  /** What a folder holds, of what the person can open (DM-02.5). */
  diagramCount: (diagramCount: number, hasOtherDiagrams: boolean) => {
    if (diagramCount > 0) {
      return countDiagrams(diagramCount);
    }
    return hasOtherDiagrams ? "No diagrams you can open" : "No diagrams";
  },
  emptyFolder: "No diagrams in this folder yet. New diagram makes one here.",
  noneToOpen: "You cannot open the diagrams in this folder.",
  loadFailed: "The folders cannot be shown.",
  tryAgain: "Try again",
  /** The diagram was made, but its folder did not take it. */
  notInFolder: (folderName: string) => `The diagram is not in the folder ${folderName}`,
  /** In a card's menu (DM-02.3). */
  moveToFolder: "Move to folder",
  noFolder: "No folder",
  movedToFolder: (diagramName: string, folderName: string) =>
    `Moved "${diagramName}" to the folder ${folderName}`,
  takenOutOfFolder: (diagramName: string) => `"${diagramName}" is in no folder now`,
  notMoved: (diagramName: string) => `"${diagramName}" was not moved`,
  dialog: {
    newDescription: "Sort the diagrams of this place into folders. A diagram is in one at most.",
    renameTitle: (folderName: string) => `Rename "${folderName}"`,
    renameDescription: "Its diagrams stay in it.",
    name: "Folder name",
    create: "Create folder",
    save: "Save",
    cancel: "Cancel",
    deleteTitle: (folderName: string) => `Delete "${folderName}"?`,
    /** What becomes of the diagrams (DM-02.6). */
    deleteText: (diagramCount: number, hasOtherDiagrams: boolean) => {
      if (diagramCount === 0) {
        return hasOtherDiagrams
          ? "Its diagrams, which you cannot open, stay, without a folder."
          : "It has no diagrams.";
      }
      const kept = diagramCount === 1 ? "stays" : "stay";
      const others = hasOtherDiagrams ? " Diagrams you cannot open stay too." : "";
      return `Its ${countDiagrams(diagramCount)} ${kept}, without a folder.${others}`;
    },
  },
};
