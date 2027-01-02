// The sample folders of the design preview (DM-02), kept in the page: they can be made, renamed and
// deleted, but nothing is asked of a server and a reload brings them back.
import type { FolderPorts } from "#lib/features/dashboard/folders-state.svelte.ts";
import type { MoveRequests } from "#lib/features/diagrams/move-diagram-state.svelte.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { Folder } from "#lib/server-api/folders-client.ts";
import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

export const previewFolderViews = [
  "folders",
  "no-folders",
  "many-folders",
  "member-folders",
] as const;
export type PreviewFolderView = (typeof previewFolderViews)[number];

const longFolderNames = [
  "Orders, invoices and everything the accounting department asks for at the end of a quarter",
  "customer_support_tickets_and_their_attachments_before_the_move_to_the_new_warehouse",
  "Drafts",
];

function sampleFolder(name: string, position: number, hasOtherDiagrams = false): Folder {
  return { id: `folder-${position + 1}`, name, hasOtherDiagrams };
}

function foldersOf(view: PreviewFolderView): Folder[] {
  if (view === "no-folders") {
    return [];
  }
  if (view === "many-folders") {
    return Array.from({ length: 20 }, (_, position) => {
      const number = String(position + 1).padStart(2, "0");
      return sampleFolder(`${number} ${longFolderNames[position % 3] ?? ""}`, position);
    });
  }
  // A member cannot open every diagram of the first folder, and none of the last one's.
  const isMember = view === "member-folders";
  return [
    sampleFolder("Archive", 0, isMember),
    sampleFolder("Billing", 1),
    sampleFolder("Drafts", 2, isMember),
  ];
}

const sampleDiagrams = [
  { name: "Online shop", folderId: "folder-1" },
  { name: "Old shop", folderId: "folder-1" },
  { name: "Invoices", folderId: "folder-2" },
  { name: "Notes", folderId: null },
];

export function previewDiagramsIn(view: PreviewFolderView): DashboardDiagram[] {
  const savedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  return sampleDiagrams.map(({ name, folderId }, position) => ({
    id: `sample-${position + 1}`,
    name,
    description: "",
    dialect: "postgresql",
    tableCount: 12 - position,
    editedAt: savedAt,
    createdAt: savedAt,
    thumbnailRevision: null,
    isFavorite: position === 0,
    visibility: "private",
    access: view === "member-folders" ? "view" : "admin",
    folderId: view === "no-folders" ? null : folderId,
    revision: 1,
  }));
}

/** The requests about folders, answered from the page as the server would. */
export function previewFolderRequests(
  view: PreviewFolderView,
): Omit<FolderPorts, "onDeleted" | "onSignedOut"> {
  let folders = foldersOf(view);

  function checkedName(name: string, renamedFolderId: string | null): string {
    const trimmedName = name.trim();
    if (trimmedName === "" || trimmedName.length > 100) {
      throw new AuthRequestError({
        code: "invalid_fields",
        message: "Some fields are not valid.",
        status: 422,
        fields: { name: { code: "length", message: "A name has 1 to 100 characters." } },
      });
    }
    const isTaken = folders.some(
      ({ id, name: folderName }) =>
        id !== renamedFolderId && folderName.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (isTaken) {
      throw new AuthRequestError({
        code: "folder_name_taken",
        message: "There is a folder with this name already.",
        status: 409,
      });
    }
    return trimmedName;
  }

  return {
    listFolders: async () => folders,
    createFolder: async (_place, name) => {
      const folder = { ...sampleFolder(checkedName(name, null), 0), id: crypto.randomUUID() };
      folders = [...folders, folder];
      return folder;
    },
    renameFolder: async (_place, folderId, name) => {
      const savedName = checkedName(name, folderId);
      folders = folders.map((folder) =>
        folder.id === folderId ? { ...folder, name: savedName } : folder,
      );
      return savedName;
    },
    deleteFolder: async (_place, folderId) => {
      folders = folders.filter(({ id }) => id !== folderId);
    },
    putDiagramInFolder: async () => {},
  };
}

/** How many discussions the sample diagrams have; the others have none. */
const sampleThreadCounts: Readonly<Record<string, number>> = { "sample-1": 4, "sample-2": 1 };

/**
 * Moving a sample diagram (DM-06.4): into the team the person owns four people lose access and the
 * link stays, into the one they are a plain member of the server refuses, and else nobody does. Its
 * discussions go along everywhere (DS-06.7).
 */
export const previewMoveRequests: MoveRequests = {
  readMoveOutlook: async (diagramId, teamId) => ({
    ...(teamId === "owner"
      ? { losingAccessCount: 4, isPublic: true }
      : { losingAccessCount: 0, isPublic: false }),
    threadCount: sampleThreadCounts[diagramId] ?? 0,
    canvasThreadCount: 0,
    proposalCount: 0,
  }),
  moveDiagram: async (_diagramId, teamId) => {
    if (teamId === "member") {
      throw new AuthRequestError({
        code: "not_found",
        message: "There is no team with this id.",
        status: 404,
      });
    }
  },
};
