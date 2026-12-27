// The dashboard's folders on fake requests (DM-02), with the diagrams beside them.
import { expect, test } from "vitest";

import type { Folder } from "#lib/server-api/folders-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import { personalPlace, placeKey, placeOfTeam, sharedPlace } from "#lib/storage/account-place.ts";
import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { DashboardState } from "./dashboard-state.svelte.ts";
import { FoldersState } from "./folders-state.svelte.ts";

const shop = placeOfTeam("shop");
const billing: Folder = { id: "billing", name: "Billing", hasOtherDiagrams: false };
const drafts: Folder = { id: "drafts", name: "Drafts", hasOtherDiagrams: true };

function diagram(id: string, folderId: string | null, isFavorite = false): DashboardDiagram {
  return {
    id,
    name: id,
    description: "",
    dialect: "mysql",
    tableCount: 1,
    editedAt: "2026-12-10T10:00:00Z",
    createdAt: "2026-12-01T10:00:00Z",
    thumbnailRevision: null,
    isFavorite,
    visibility: "private",
    access: "admin",
    folderId,
    revision: 1,
  };
}

function refusal(code: string, status: number, message: string): AuthRequestError {
  return new AuthRequestError({ code, status, message });
}

/** A dashboard with two folders in Personal, whose next folder request can be made to fail. */
function dashboardWithFolders() {
  const asked: string[] = [];
  const deleted: { folderId: string; wasOpen: boolean }[] = [];
  const answers: { failure: AuthRequestError | null } = { failure: null };
  function answer(request: string) {
    asked.push(request);
    if (answers.failure !== null) {
      throw answers.failure;
    }
  }
  const folders = new FoldersState(
    {
      listFolders: async (place) => {
        answer(`list ${placeKey(place)}`);
        if (place.kind === "team") {
          throw refusal("not_found", 404, "Not found.");
        }
        return [billing, drafts];
      },
      createFolder: async (place, name) => {
        answer(`create ${placeKey(place)}`);
        return { id: "made", name: name.trim(), hasOtherDiagrams: false };
      },
      renameFolder: async (_place, folderId, name) => {
        answer(`rename ${folderId}`);
        return name.trim();
      },
      deleteFolder: async (_place, folderId) => answer(`delete ${folderId}`),
      putDiagramInFolder: async (diagramId, folderId) => answer(`put ${diagramId} ${folderId}`),
      onDeleted: (folder, wasOpen) => {
        deleted.push({ folderId: folder.id, wasOpen });
        dashboard.forgetFolder(folder.id);
      },
      onSignedOut: () => asked.push("signed out"),
    },
    "Not understood.",
  );
  const dashboard = new DashboardState(
    {
      listDashboard: async (place = personalPlace) => {
        if (place.kind === "team") {
          throw new StorageError("not_found", "Not found.");
        }
        return [
          diagram("invoices", "billing"),
          diagram("payments", "billing", true),
          diagram("notes", null, true),
        ];
      },
      setFavorite: async () => {},
      remove: async () => {},
      leave: async () => {},
    },
    null,
    folders,
  );
  return { dashboard, folders, asked, deleted, answers };
}

async function openedDashboard() {
  const opened = dashboardWithFolders();
  await opened.dashboard.openPlace(personalPlace);
  await opened.folders.whenRead();
  return opened;
}

const shownIds = (dashboard: DashboardState) => dashboard.shownDiagrams.map(({ id }) => id).sort();
const names = (folders: FoldersState) => folders.folders.map(({ name }) => name);

test("DM-02.4 a folder shows its own diagrams, All diagrams and Favorites those of the place", async () => {
  const { dashboard, folders } = await openedDashboard();
  expect(shownIds(dashboard)).toEqual(["invoices", "notes", "payments"]);
  dashboard.chooseView("all", "billing");
  expect(folders.openFolder).toEqual(billing);
  expect(shownIds(dashboard)).toEqual(["invoices", "payments"]);
  dashboard.chooseView("favorites", "billing");
  expect(folders.openFolder).toBeNull();
  expect(shownIds(dashboard)).toEqual(["notes", "payments"]);
  dashboard.chooseView("all", "gone");
  expect(folders.openFolder).toBeNull();
  expect(shownIds(dashboard)).toEqual(["invoices", "notes", "payments"]);
});

test("DM-02.5 a folder counts the listed diagrams, also after one is deleted", async () => {
  const { dashboard } = await openedDashboard();
  expect(dashboard.countInFolder("billing")).toBe(2);
  expect(dashboard.countInFolder("drafts")).toBe(0);
  await dashboard.remove("invoices");
  expect(dashboard.countInFolder("billing")).toBe(1);
});

test("DM-02.4 a team that is gone shows Personal with its folders, and Shared with me has none", async () => {
  const { dashboard, folders, asked } = dashboardWithFolders();
  await dashboard.openPlace(shop);
  await folders.whenRead();
  expect(dashboard.isLoading).toBe(false);
  expect(names(folders)).toEqual(["Billing", "Drafts"]);
  await dashboard.openPlace(sharedPlace);
  await folders.whenRead();
  expect(folders.folders).toEqual([]);
  expect(asked).toEqual(["list team:shop", "list personal"]);
});

test("DM-02.1 a folder made and one renamed stand by name", async () => {
  const { folders, asked } = await openedDashboard();
  folders.openDialog({ kind: "new" });
  await folders.create(" customers ");
  expect(folders.isDialogOpen).toBe(false);
  expect(folders.madeFolderId).toBe("made");
  expect(names(folders)).toEqual(["Billing", "customers", "Drafts"]);
  await folders.rename(billing, "Invoices");
  expect(names(folders)).toEqual(["customers", "Drafts", "Invoices"]);
  expect(asked).toEqual(["list personal", "create personal", "rename billing"]);
});

test("DM-02.1 a taken name is said at the field, and the dialog stays", async () => {
  const { folders, answers } = await openedDashboard();
  folders.openDialog({ kind: "new" });
  answers.failure = refusal("folder_name_taken", 409, "Taken.");
  await folders.create("billing");
  expect(folders.isDialogOpen).toBe(true);
  expect(folders.nameError).toBe("Taken.");
  expect(folders.problem).toBeNull();
  expect(names(folders)).toEqual(["Billing", "Drafts"]);
});

test("DM-02.6 a deleted folder leaves its diagrams in the place", async () => {
  const { dashboard, folders, deleted } = await openedDashboard();
  dashboard.chooseView("all", "billing");
  await folders.delete(billing);
  expect(deleted).toEqual([{ folderId: "billing", wasOpen: true }]);
  expect(names(folders)).toEqual(["Drafts"]);
  expect(shownIds(dashboard)).toEqual(["invoices", "notes", "payments"]);
  expect(dashboard.diagrams.every(({ folderId }) => folderId === null)).toBe(true);
});

test("DM-02.6 a refused delete is said in the dialog and keeps the folder", async () => {
  const { folders, deleted, answers } = await openedDashboard();
  folders.openDialog({ kind: "delete", folder: billing, diagramCount: 2 });
  answers.failure = refusal("internal", 500, "Something went wrong.");
  await folders.delete(billing);
  expect(folders.isDialogOpen).toBe(true);
  expect(folders.problem).toBe("Something went wrong.");
  expect(deleted).toEqual([]);
  expect(names(folders)).toEqual(["Billing", "Drafts"]);
});

test("DM-02.4 folders that cannot be read leave the diagrams, and Try again brings them", async () => {
  const { dashboard, folders, answers } = dashboardWithFolders();
  answers.failure = refusal("unreachable", 0, "No answer.");
  dashboard.chooseView("all", "billing");
  await dashboard.openPlace(personalPlace);
  await folders.whenRead();
  expect(folders.status).toBe("failed");
  expect(dashboard.isLoading).toBe(false);
  expect(shownIds(dashboard)).toHaveLength(3);
  answers.failure = null;
  await folders.readAgain();
  expect(shownIds(dashboard)).toEqual(["invoices", "payments"]);
});

test("DM-02.4 only a diagram of the place shown goes into the open folder", async () => {
  const { dashboard, folders, answers, asked } = await openedDashboard();
  expect(folders.openFolderFor(null)).toBeNull();
  dashboard.chooseView("all", "billing");
  expect(folders.openFolderFor("shop")).toBeNull();
  expect(folders.openFolderFor(null)).toEqual(billing);
  expect(await folders.putDiagram("orders", billing)).toBeNull();
  expect(asked.at(-1)).toBe("put orders billing");
  expect(await folders.putDiagram("orders", null)).toBeNull();
  expect(asked.at(-1)).toBe("put orders null");
  answers.failure = refusal("folder_not_found", 422, "No such folder.");
  expect(await folders.putDiagram("orders", billing)).toBe("No such folder.");
  // Somebody else deleted the folder, so the list is read again.
  expect(asked.at(-1)).toBe("list personal");
});
