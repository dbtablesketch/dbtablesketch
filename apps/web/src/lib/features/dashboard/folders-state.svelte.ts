// The folders of the place the dashboard shows (DM-02): its list, the folder that is open, and
// making, renaming and deleting one. The requests come in as functions, so the page on the server and
// the design preview share it. DashboardState opens the place here together with its diagrams.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { Folder, FolderPlace, FoldersClient } from "#lib/server-api/folders-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  type AccountPlace,
} from "#lib/storage/account-place.ts";

/** What the folders ask for and tell. */
export type FolderPorts = Pick<
  FoldersClient,
  "listFolders" | "createFolder" | "renameFolder" | "deleteFolder" | "putDiagramInFolder"
> & {
  /** The folder is gone and its diagrams are in none; `wasOpen` when the page showed it. */
  onDeleted(folder: Folder, wasOpen: boolean): void;
  onSignedOut(): void;
};

export type FolderDialog =
  | { kind: "new" }
  | { kind: "rename"; folder: Folder }
  /** With its number of diagrams when asked, which the closing dialog still says. */
  | { kind: "delete"; folder: Folder; diagramCount: number };

export type FoldersStatus = "loading" | "ready" | "failed";

/** By name without regard to case, as the server lists them. */
function compareFolders(first: Folder, second: Folder): number {
  const firstName = first.name.toLowerCase();
  const secondName = second.name.toLowerCase();
  if (firstName === secondName) {
    return first.id < second.id ? -1 : 1;
  }
  return firstName < secondName ? -1 : 1;
}

export class FoldersState {
  /** The place whose folders are listed; null before the first one is opened. */
  #place: AccountPlace | null = null;
  /** The newest read, which whoever needs the folders waits for. */
  #reading: Promise<void> = Promise.resolve();
  /** Counts the reads, so an answer that comes after a newer one was asked for is dropped. */
  #readNumber = 0;
  readonly #ports: FolderPorts;
  readonly #unexpectedAnswer: string;

  status = $state<FoldersStatus>("loading");
  folders = $state.raw<readonly Folder[]>([]);
  /** The folder the address asks for, which can be gone. */
  askedFolderId = $state<string | null>(null);
  /** The folder shown; null for the whole place, also while an asked one is not known. */
  readonly openFolder = $derived(
    this.folders.find((folder) => folder.id === this.askedFolderId) ?? null,
  );

  /** The dialog shown last; it stays while it fades out, so `isDialogOpen` says if it is open. */
  dialog = $state.raw<FolderDialog | null>(null);
  isDialogOpen = $state(false);
  isBusy = $state(false);
  /** What is wrong with the typed name, in the server's words. */
  nameError = $state<string | null>(null);
  /** Why the last action failed, for what no field is to blame. */
  problem = $state<string | null>(null);
  /** The folder made last, which gets the focus once the dialog is gone. */
  madeFolderId: string | null = null;

  constructor(ports: FolderPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** Reads the place's folders unless they are there or on their way; again after a failure. */
  openPlace(place: AccountPlace): Promise<void> {
    if (this.#place === null || !isSamePlace(place, this.#place) || this.status === "failed") {
      this.#place = place;
      this.folders = [];
      this.status = "loading";
      this.#reading = this.#read();
    }
    return this.#reading;
  }

  /** Resolves once the newest read is in. */
  whenRead(): Promise<void> {
    return this.#reading;
  }

  /** Reads the folders again and keeps what is shown until they are in. */
  readAgain(): Promise<void> {
    this.#reading = this.#read();
    return this.#reading;
  }

  async #read(): Promise<void> {
    this.#readNumber += 1;
    const readNumber = this.#readNumber;
    const place = this.#place ?? personalPlace;
    try {
      const folders = place.kind === "shared" ? [] : await this.#ports.listFolders(place);
      if (readNumber === this.#readNumber) {
        this.folders = folders;
        this.status = "ready";
      }
    } catch (error) {
      if (readNumber !== this.#readNumber) {
        return;
      }
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
      }
      // The diagrams are there all the same; the list of folders says that it is not.
      this.status = "failed";
    }
  }

  openDialog(dialog: FolderDialog): void {
    this.#clearProblems();
    this.madeFolderId = null;
    this.dialog = dialog;
    this.isDialogOpen = true;
  }

  closeDialog(): void {
    if (!this.isBusy) {
      this.isDialogOpen = false;
    }
  }

  /** Makes a folder in the place shown (DM-02.1). */
  async create(name: string): Promise<void> {
    await this.#run(async (place) => {
      const folder = await this.#ports.createFolder(place, name);
      return () => {
        this.madeFolderId = folder.id;
        this.folders = [...this.folders, folder].sort(compareFolders);
      };
    });
  }

  async rename(folder: Folder, name: string): Promise<void> {
    await this.#run(async (place) => {
      const savedName = await this.#ports.renameFolder(place, folder.id, name);
      return () => {
        this.folders = this.folders
          .map((current) => (current.id === folder.id ? { ...current, name: savedName } : current))
          .sort(compareFolders);
      };
    });
  }

  /** Deletes a folder and none of its diagrams (DM-02.6). */
  async delete(folder: Folder): Promise<void> {
    await this.#run(async (place) => {
      await this.#ports.deleteFolder(place, folder.id);
      return () => {
        const wasOpen = this.openFolder?.id === folder.id;
        this.folders = this.folders.filter((current) => current.id !== folder.id);
        this.#ports.onDeleted(folder, wasOpen);
      };
    });
  }

  /** The folder a diagram made now goes into: the open one, for a diagram of its own place. */
  openFolderFor(teamId: string | null): Folder | null {
    return this.#place !== null && isSamePlace(placeOfTeam(teamId), this.#place)
      ? this.openFolder
      : null;
  }

  /** Puts a diagram into the folder, or into none for null; answers why not, or null once done. */
  async putDiagram(diagramId: string, folder: Folder | null): Promise<string | null> {
    try {
      await this.#ports.putDiagramInFolder(diagramId, folder?.id ?? null);
      return null;
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
      } else if (isRefusal(error, "folder_not_found")) {
        // Somebody else deleted it, so the list is out of date.
        void this.readAgain();
      }
      return problemMessageOf(error, this.#unexpectedAnswer);
    }
  }

  /**
   * Runs one change at a time and closes the dialog, or says in it why the change failed. The change
   * answers what to do with the list, which another place may have replaced meanwhile.
   */
  async #run(change: (place: FolderPlace) => Promise<() => void>): Promise<void> {
    const place = this.#place;
    if (this.isBusy || place === null || place.kind === "shared") {
      return;
    }
    this.isBusy = true;
    this.#clearProblems();
    try {
      const changeList = await change(place);
      if (this.#place !== null && isSamePlace(place, this.#place)) {
        // A read that began before the change does not know of it.
        this.#readNumber += 1;
        changeList();
        if (this.status === "failed") {
          void this.readAgain();
        }
      }
      this.isDialogOpen = false;
    } catch (error) {
      this.#showFailure(error);
    } finally {
      this.isBusy = false;
    }
  }

  #showFailure(error: unknown): void {
    if (isSignedOut(error)) {
      this.isDialogOpen = false;
      this.#ports.onSignedOut();
      return;
    }
    const message = problemMessageOf(error, this.#unexpectedAnswer);
    if (error instanceof AuthRequestError) {
      const fieldMessage = error.fields.name?.message;
      if (fieldMessage !== undefined || error.code === "folder_name_taken") {
        this.nameError = fieldMessage ?? message;
        return;
      }
    }
    this.problem = message;
    if (isRefusal(error, "not_found")) {
      // Somebody else deleted it, so the list is out of date.
      void this.readAgain();
    }
  }

  #clearProblems(): void {
    this.nameError = null;
    this.problem = null;
  }
}
