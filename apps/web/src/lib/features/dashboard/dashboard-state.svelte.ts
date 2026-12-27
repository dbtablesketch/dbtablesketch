// The server dashboard's state (DM-01, DM-06, DM-10): the diagrams of one place, Personal, a team or
// Shared with me, from one list request, sorted by Last edited, Created or Name (remembered in this browser), All diagrams or
// Favorites (from the URL), and the star that flips at once and puts itself back on failure. An open
// folder (DM-02.4) narrows All diagrams to its own; the folders themselves are in FoldersState.
// Components render it; only this class talks to the server, through ServerStorage.
import { getContext, setContext } from "svelte";

import {
  isSamePlace,
  personalPlace,
  rememberPlace,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";
import type { DashboardDiagram, ServerStorage } from "#lib/storage/server-storage.ts";
import {
  storageProblemOf,
  toStorageError,
  type StorageError,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";
import { messages } from "#lib/i18n/en.ts";

import type { FoldersState } from "./folders-state.svelte.ts";
import { folderParameter } from "./place-address.ts";

export type DashboardSort = "edited" | "created" | "name";
export type DashboardView = "all" | "favorites";
export type DashboardStatus = "loading" | "ready" | "failed";

/** The server calls the dashboard makes; ServerStorage in the app, a fake in tests. */
export type DashboardClient = Pick<
  ServerStorage,
  "listDashboard" | "setFavorite" | "remove" | "leave"
>;

type RememberingStorage = Pick<Storage, "getItem" | "setItem">;

/** Where the chosen sort is kept in this browser (DM-01.2). */
export const dashboardSortStorageKey = "dbtablesketch:dashboard-sort";

const dashboardSorts: DashboardSort[] = ["edited", "created", "name"];
const defaultSort: DashboardSort = "edited";
const viewParameter = "view";

function browserStorage(): RememberingStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The stored sort, or Last edited when none is stored, it is unknown or storage is blocked. */
function readStoredSort(storage: RememberingStorage | null): DashboardSort {
  try {
    const stored = storage?.getItem(dashboardSortStorageKey) ?? null;
    return dashboardSorts.includes(stored as DashboardSort)
      ? (stored as DashboardSort)
      : defaultSort;
  } catch {
    return defaultSort;
  }
}

function timeOf(isoTime: string): number {
  const time = Date.parse(isoTime);
  return Number.isNaN(time) ? 0 : time;
}

function compareNames(first: DashboardDiagram, second: DashboardDiagram): number {
  return first.name.localeCompare(second.name, undefined, { sensitivity: "base" });
}

/** Newest first for the two times, A to Z ignoring case for Name; ties keep a stable order. */
function compareForSort(sort: DashboardSort) {
  return (first: DashboardDiagram, second: DashboardDiagram): number => {
    const byNewestEdit = timeOf(second.editedAt) - timeOf(first.editedAt);
    if (sort === "name") {
      return compareNames(first, second) || byNewestEdit || first.id.localeCompare(second.id);
    }
    const byChosenTime =
      sort === "created" ? timeOf(second.createdAt) - timeOf(first.createdAt) : byNewestEdit;
    return byChosenTime || compareNames(first, second) || first.id.localeCompare(second.id);
  };
}

/** The diagrams one view shows, in the chosen sort (DM-01.2, DM-10.3). */
export function diagramsInView(
  diagrams: readonly DashboardDiagram[],
  view: DashboardView,
  sort: DashboardSort,
): DashboardDiagram[] {
  const inView = view === "favorites" ? diagrams.filter((diagram) => diagram.isFavorite) : diagrams;
  return [...inView].sort(compareForSort(sort));
}

/** The parts of an address the view reads: a URL, or SvelteKit's read-only `page.url`. */
export type DashboardAddress = Pick<URL, "pathname" | "hash"> & {
  readonly searchParams: Pick<URLSearchParams, "get" | "entries">;
};

/** Favorites for `?view=favorites`, All diagrams for anything else (DM-10.3). */
export function viewFromUrl(url: DashboardAddress): DashboardView {
  return url.searchParams.get(viewParameter) === "favorites" ? "favorites" : "all";
}

/**
 * The same address with the view in it, as a path for the router: `?view=favorites`, or no
 * parameter for All diagrams; other parameters and the hash stay. Both show the whole place, so an
 * open folder goes off the address.
 */
export function urlForView(view: DashboardView, url: DashboardAddress): string {
  const otherParameters = [...url.searchParams.entries()].filter(
    ([name]) => name !== viewParameter && name !== folderParameter,
  );
  const parameters: Array<[string, string]> =
    view === "favorites" ? [...otherParameters, [viewParameter, "favorites"]] : otherParameters;
  const query = parameters
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join("&");
  const search = query === "" ? "" : `?${query}`;
  return `${url.pathname}${search}${url.hash}`;
}

export class DashboardState {
  readonly #client: DashboardClient;
  /** Where the sort and the place are remembered. */
  readonly #browserStorage: RememberingStorage | null;
  /** The first read of the list, shared by everyone who waits for it (`loadOnce`). */
  #firstLoad: Promise<void> | null = null;
  /** Counts the reads, so an answer that comes after another place was opened is dropped. */
  #loadNumber = 0;
  #hasAskedForShared = false;
  /** The folders of the place; null where the page shows none. */
  readonly folders: FoldersState | null;
  /** The place whose diagrams the list holds or is reading (DM-06.1). */
  place = $state.raw<AccountPlace>(personalPlace);
  /** Whether somebody shared a diagram with the person, known once asked (`askForShared`). */
  hasShared = $state(false);
  diagrams = $state.raw<DashboardDiagram[]>([]);
  status = $state<DashboardStatus>("loading");
  /** Why the list could not be read, when status is `failed`. */
  problem = $state<StorageProblem | null>(null);
  sort = $state<DashboardSort>(defaultSort);
  view = $state<DashboardView>("all");
  /** The diagrams the chosen view or the open folder shows, in the chosen sort. */
  readonly shownDiagrams = $derived.by(() => {
    const openFolder = this.folders?.openFolder ?? null;
    const diagrams =
      openFolder === null
        ? this.diagrams
        : this.diagrams.filter((diagram) => diagram.folderId === openFolder.id);
    return diagramsInView(diagrams, this.view, this.sort);
  });
  /**
   * How many diagrams each folder shows, by its id: those the person can open (DM-02.5). Counted here
   * and not taken from the folders' list, so a card deleted or added counts at once.
   */
  readonly #folderCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const { folderId } of this.diagrams) {
      if (folderId !== null) {
        counts[folderId] = (counts[folderId] ?? 0) + 1;
      }
    }
    return counts;
  });
  /** The diagrams or the folders are not in yet; both show at once, so no card moves down. */
  readonly isLoading = $derived.by(
    () =>
      this.status === "loading" || (this.status === "ready" && this.folders?.status === "loading"),
  );

  /** `storage` is null where the browser keeps nothing; the sort then lasts for this visit. */
  constructor(
    client: DashboardClient,
    storage: RememberingStorage | null = browserStorage(),
    folders: FoldersState | null = null,
  ) {
    this.#client = client;
    this.folders = folders;
    this.#browserStorage = storage;
    this.sort = readStoredSort(storage);
  }

  /**
   * Reads the place's list in one request (DM-01.1). A place that is gone, a team the person is not
   * in or Shared with me with nothing in it, shows Personal instead (DM-06.1).
   */
  async load(): Promise<void> {
    this.#loadNumber += 1;
    const loadNumber = this.#loadNumber;
    void this.folders?.openPlace(this.place);
    try {
      const askedPlace = this.place;
      const { place, diagrams } = await this.#readPlace(askedPlace);
      if (loadNumber !== this.#loadNumber) {
        return;
      }
      this.place = place;
      if (!isSamePlace(place, askedPlace)) {
        void this.folders?.openPlace(place);
      }
      this.diagrams = diagrams;
      this.hasShared ||= place.kind === "shared";
      this.status = "ready";
      this.problem = null;
      rememberPlace(place, this.#browserStorage);
    } catch (error) {
      if (loadNumber !== this.#loadNumber) {
        return;
      }
      this.status = "failed";
      this.problem = storageProblemOf(error);
    }
  }

  async #readPlace(
    place: AccountPlace,
  ): Promise<{ place: AccountPlace; diagrams: DashboardDiagram[] }> {
    if (place.kind !== "personal") {
      try {
        const diagrams = await this.#client.listDashboard(place);
        if (place.kind === "team" || diagrams.length > 0) {
          return { place, diagrams };
        }
      } catch (error) {
        if (storageProblemOf(error) !== "not_found") {
          throw error;
        }
      }
    }
    return { place: personalPlace, diagrams: await this.#client.listDashboard(personalPlace) };
  }

  /** Shows another place, or keeps the list when it is the one shown; resolves once it is read. */
  openPlace(place: AccountPlace): Promise<void> {
    if (this.#firstLoad === null || !isSamePlace(place, this.place)) {
      this.place = place;
      this.diagrams = [];
      this.status = "loading";
      this.#firstLoad = this.load();
    }
    return this.#firstLoad;
  }

  /** Asks once whether anything is shared with the person, for the places' menu (DM-06.1). */
  async askForShared(): Promise<void> {
    if (this.#hasAskedForShared || this.hasShared) {
      return;
    }
    this.#hasAskedForShared = true;
    try {
      this.hasShared = (await this.#client.listDashboard(sharedPlace)).length > 0;
    } catch {
      // The menu asks again the next time it opens.
      this.#hasAskedForShared = false;
    }
  }

  /**
   * Reads the list unless a read already started, and resolves once it is in: the dashboard and
   * the reopening of the last diagram (PG-08.9) share one request (DM-01.1).
   */
  loadOnce(): Promise<void> {
    this.#firstLoad ??= this.load();
    return this.#firstLoad;
  }

  /** Sorts the list and remembers the sort in this browser (DM-01.2). */
  chooseSort(sort: DashboardSort): void {
    this.sort = sort;
    try {
      this.#browserStorage?.setItem(dashboardSortStorageKey, sort);
    } catch {
      // Storage can be blocked (private windows); the sort then lasts for this visit only.
    }
  }

  /**
   * Shows All diagrams, one folder of it or Favorites, which are the whole place's; the page keeps
   * the URL in step (`urlForView`).
   */
  chooseView(view: DashboardView, folderId: string | null = null): void {
    this.view = view;
    if (this.folders) {
      this.folders.askedFolderId = view === "all" ? folderId : null;
    }
  }

  /** How many diagrams the folder shows the person (DM-02.5). */
  countInFolder(folderId: string): number {
    return this.#folderCounts[folderId] ?? 0;
  }

  /** Takes the diagrams of a deleted folder out of it (DM-02.6). */
  forgetFolder(folderId: string): void {
    this.diagrams = this.diagrams.map((diagram) =>
      diagram.folderId === folderId ? { ...diagram, folderId: null } : diagram,
    );
  }

  /** Puts a diagram into a folder, or into none for null, once the server has (DM-02.3). */
  putInFolder(diagramId: string, folderId: string | null): void {
    this.#changeDiagram(diagramId, (diagram) => ({ ...diagram, folderId }));
  }

  /** Takes a diagram off the list that the server has moved to another place (DM-06.4). */
  takeOff(diagramId: string): void {
    this.diagrams = this.diagrams.filter((diagram) => diagram.id !== diagramId);
  }

  /**
   * Remembers the place shown before the page goes to an address that may name none, as Personal's:
   * another tab can have remembered another place meanwhile.
   */
  rememberShownPlace(): void {
    rememberPlace(this.place, this.#browserStorage);
  }

  /**
   * Stars or unstars a diagram at once, then tells the server (DM-10.2). On failure the star goes
   * back and the error is returned for the toast; null when the server took it.
   */
  async setFavorite(diagramId: string, isFavorite: boolean): Promise<StorageError | null> {
    const diagram = this.diagrams.find((candidate) => candidate.id === diagramId);
    if (!diagram) {
      return null;
    }
    const wasFavorite = diagram.isFavorite;
    this.#changeDiagram(diagramId, (current) => ({ ...current, isFavorite }));
    try {
      await this.#client.setFavorite(diagramId, isFavorite);
      return null;
    } catch (error) {
      this.#changeDiagram(diagramId, (current) => ({ ...current, isFavorite: wasFavorite }));
      return toStorageError(error, messages.serverStorage.unexpectedAnswer);
    }
  }

  /** Deletes a diagram on the server, then takes it off the list. Throws a StorageError. */
  async remove(diagramId: string): Promise<void> {
    await this.#client.remove(diagramId);
    this.diagrams = this.diagrams.filter((diagram) => diagram.id !== diagramId);
  }

  /**
   * Ends a guest's own access on the server (TM-06.4), then takes the diagram off the list. Throws a
   * StorageError.
   */
  async leave(diagramId: string): Promise<void> {
    await this.#client.leave(diagramId);
    this.diagrams = this.diagrams.filter((diagram) => diagram.id !== diagramId);
    if (this.place.kind === "shared" && this.diagrams.length === 0) {
      this.hasShared = false;
      this.#hasAskedForShared = false;
    }
  }

  /** Puts a changed diagram in place of the one with its id (Edit, a new thumbnail). */
  replace(diagram: DashboardDiagram): void {
    this.#changeDiagram(diagram.id, () => diagram);
  }

  /** Adds a new diagram (Make a copy); the sort places it. */
  add(diagram: DashboardDiagram): void {
    this.diagrams = [...this.diagrams.filter((current) => current.id !== diagram.id), diagram];
  }

  #changeDiagram(diagramId: string, change: (diagram: DashboardDiagram) => DashboardDiagram): void {
    this.diagrams = this.diagrams.map((diagram) =>
      diagram.id === diagramId ? change(diagram) : diagram,
    );
  }
}

const contextKey = Symbol("dashboard-state");

export function provideDashboardState(
  client: DashboardClient,
  storage?: RememberingStorage | null,
  folders?: FoldersState,
): DashboardState {
  return setContext(contextKey, new DashboardState(client, storage, folders));
}

export function useDashboardState(): DashboardState {
  return getContext<DashboardState>(contextKey);
}
