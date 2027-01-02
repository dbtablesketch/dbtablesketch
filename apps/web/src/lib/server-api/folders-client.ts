// The server's folder endpoints (DM-02): the folders of a person's own diagrams and of a team, and
// the folder a diagram is in. Every failure is an `AuthRequestError` (server-api-request.ts).
import type { AccountPlace } from "#lib/storage/account-place.ts";

import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "./server-api-request.ts";

/** A folder as its place lists it. How many diagrams it shows comes from the place's own list. */
export type Folder = {
  id: string;
  name: string;
  /** Whether it also holds diagrams the person cannot open; the server never says how many. */
  hasOtherDiagrams: boolean;
};

/** The places that have folders: Shared with me has none. */
export type FolderPlace = Exclude<AccountPlace, { kind: "shared" }>;

type FolderBody = { id: string; name: string; has_other_diagrams?: unknown };

/** The folder endpoints, on a `fetch` that tests can replace. */
export class FoldersClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** The place's folders by name; 404 `not_found` for a team the person is not in. */
  async listFolders(place: FolderPlace): Promise<Folder[]> {
    const answer = await this.#requester.send<unknown>("GET", foldersPath(place));
    if (!Array.isArray(answer)) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return (answer as FolderBody[]).map(folderOf);
  }

  /** Makes an empty folder (DM-02.1): 409 `folder_name_taken`. */
  async createFolder(place: FolderPlace, name: string): Promise<Folder> {
    return folderOf(await this.#requester.send<FolderBody>("POST", foldersPath(place), { name }));
  }

  /** Gives a folder another name; answers the name as the server keeps it. */
  async renameFolder(place: FolderPlace, folderId: string, name: string): Promise<string> {
    const path = foldersPath(place, folderId);
    return (await this.#requester.send<FolderBody>("PATCH", path, { name })).name;
  }

  /** Deletes a folder and none of its diagrams (DM-02.6). */
  async deleteFolder(place: FolderPlace, folderId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", foldersPath(place, folderId));
  }

  /** Puts a diagram into a folder of its place, or out of every one for null (DM-02.3). */
  async putDiagramInFolder(diagramId: string, folderId: string | null): Promise<void> {
    const path = `/api/diagrams/${encodeURIComponent(diagramId)}/folder`;
    await this.#requester.sendWithoutAnswer("PUT", path, { folder_id: folderId });
  }
}

function foldersPath(place: FolderPlace, folderId?: string): string {
  const placePath = place.kind === "team" ? `/teams/${encodeURIComponent(place.teamId)}` : "";
  const folderPath = folderId === undefined ? "" : `/${encodeURIComponent(folderId)}`;
  return `/api${placePath}/folders${folderPath}`;
}

/** A folder just made has no diagrams, so its answer does not speak of others. */
function folderOf(body: FolderBody): Folder {
  return { id: body.id, name: body.name, hasOtherDiagrams: body.has_other_diagrams === true };
}
