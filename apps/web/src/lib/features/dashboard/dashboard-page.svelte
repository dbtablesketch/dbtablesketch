<script lang="ts">
  // The server dashboard's list (DM-01): the signed-in user's diagrams from one list request, as
  // a grid of cards under the view and sort row (DM-10.3, DM-01.2), the first-use state when there
  // are none (DM-01.4), and the reason with Try again when the list cannot be read. The page
  // provides the state (provideDashboardState) and sets the view from the URL. A card's Delete asks
  // first and takes the card off only once the server has deleted the diagram (DM-01.5). Its Edit
  // saves the name and description and puts the changed card in place without a reload (DM-08.1).
  // Its Make a copy makes "Copy of <name>" on the server and shows its card, or adds the diagram
  // into another of the user's diagrams; the page stays (DM-11.4, DM-11.6). Under Shared with me a
  // card has Leave, which asks first too (TM-06.4). The place's folders stand above the cards, and an
  // open one shows only its own (DM-02.4). Move to folder and Move to put a diagram elsewhere
  // (card-moves.svelte.ts). With many diagrams the
  // grid draws only the card rows in view and one more on each side (DM-01.8,
  // dashboard-grid-window.ts); the window scrolls, so the grid follows the window's scroll.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { onDestroy, onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { forgetAssistantChats } from "#lib/features/assistant/forget-chats.ts";
  import { allowedActionsOf } from "#lib/features/diagrams/access-level-rules.ts";
  import DeleteDiagramDialog from "#lib/features/diagrams/delete-diagram-dialog.svelte";
  import { forgetUnchangedTemplateDiagram } from "#lib/features/diagrams/unchanged-templates.ts";
  import type { MakeCopyChoice } from "#lib/features/diagrams/make-copy-dialog.svelte";
  import type { SavedDiagramChoice } from "#lib/features/diagrams/saved-diagrams-dialog.svelte";
  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { Team } from "#lib/server-api/teams-client.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import {
    isSamePlace,
    placeOfTeam,
    type AccountPlace,
    type AccountPlaceChoices,
  } from "#lib/storage/account-place.ts";
  import type { DashboardDiagram, ServerStorage } from "#lib/storage/server-storage.ts";
  import { StorageError } from "#lib/storage/storage-adapter.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { CardMoves } from "./card-moves.svelte.ts";
  import type { DashboardCopyStorage } from "./copy-dashboard-diagram.ts";
  import DashboardFirstUse from "./dashboard-first-use.svelte";
  import {
    cardRowOffsets,
    cardRows,
    columnsFor,
    dashboardGridWindow,
    estimatedRowHeight,
  } from "./dashboard-grid-window.ts";
  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import DashboardToolbar from "./dashboard-toolbar.svelte";
  import { describeCardProblem } from "./describe-card-problem.ts";
  import DiagramCard from "./diagram-card.svelte";
  import type { DiagramDetailsStorage } from "./edit-diagram-details.ts";
  import FolderDialogs from "./folder-dialogs.svelte";
  import FolderList from "./folder-list.svelte";
  import OpenFolderHeading from "./open-folder-heading.svelte";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
    /** The server's storage, which Edit and Make a copy load diagrams from and save them to. */
    storage: DiagramDetailsStorage & DashboardCopyStorage & Pick<ServerStorage, "creatingIn">;
    /** Where Make a copy can put a new diagram (DM-06.3). */
    accountPlaces: AccountPlaceChoices;
    /** Starts a core session on a new core worker, for Edit's change and Make a copy. */
    startSession: () => Promise<CoreSession>;
    /** The address of a folder of the place shown; of the whole place for null. */
    pathOfFolder: (folderId: string | null) => string;
    /**
     * Puts a diagram just made into the open folder when that is in its place, and answers the
     * folder it is in then; null for none.
     */
    onDiagramMade: (diagramId: string, teamId: string | null) => Promise<string | null>;
    /** The person's teams, with what they are in each, for Move to (DM-06.4). */
    teams: readonly Team[];
    onShowPlace: (place: AccountPlace) => void;
    onSignedOut: () => void;
  };

  let {
    onNewDiagram,
    onImport,
    storage,
    accountPlaces,
    startSession,
    pathOfFolder,
    onDiagramMade,
    teams,
    onShowPlace,
    onSignedOut,
  }: Props = $props();

  const dashboard = useDashboardState();
  const folders = dashboard.folders;
  const cardMoves = new CardMoves({
    dashboard,
    teams: () => teams,
    onShowPlace: (shownPlace) => onShowPlace(shownPlace),
  });
  const openFolder = $derived(folders?.openFolder ?? null);
  /** Whether something stands above the cards: the folders, or that they cannot be shown. */
  const hasFolders = $derived(
    folders !== null && (folders.folders.length > 0 || folders.status === "failed"),
  );
  const place = useDiagramPlace();
  let now = $state(new Date());
  let diagramToDelete = $state<DashboardDiagram | null>(null);
  let diagramToEdit = $state<DashboardDiagram | null>(null);
  // Edit's dialog and save load the first time Edit is chosen, so they stay out of the start
  // page's first load (PF-03.1).
  let EditDiagramDialog = $state<typeof import("./edit-diagram-dialog.svelte").default | null>(
    null,
  );

  // Leave's question loads the first time Leave is chosen, as Edit's dialog does.
  let LeaveDiagramDialog = $state<typeof import("./leave-diagram-dialog.svelte").default | null>(
    null,
  );
  let diagramToLeave = $state<DashboardDiagram | null>(null);

  // Make a copy's dialog and copy functions load the first time Make a copy is chosen, as Edit's do.
  let MakeCopyDialog = $state<
    typeof import("#lib/features/diagrams/make-copy-dialog.svelte").default | null
  >(null);
  let diagramToCopy = $state<DashboardDiagram | null>(null);
  let isMakeCopyOpen = $state(false);
  // Every diagram of the place that the person may change can take the copy (TM-03.6), not only the
  // ones the view shows.
  const copyTargets: SavedDiagramChoice[] = $derived(
    dashboard.diagrams
      .filter((diagram) => allowedActionsOf(diagram.access).change)
      .map((diagram) => ({
        id: diagram.id,
        name: diagram.name,
        dialect: diagram.dialect,
        tableCount: diagram.tableCount,
        savedAt: diagram.editedAt,
        linkedFileName: null,
      })),
  );

  // The virtual grid (DM-01.8). The part of the grid in view, from the grid's top, and the
  // columns, followed on scroll and resize. Until the grid is first read the view is empty, so the
  // first render draws only the first two rows, which are in view or next to it at the top, and
  // never starts thumbnails for cards the window then takes off.
  let gridElement = $state<HTMLUListElement | null>(null);
  let columns = $state(3);
  let gridWidth = $state(976);
  let viewTop = $state(0);
  let viewHeight = $state(0);
  /**
   * Measured row heights by row index, each with the row it was measured for (its columns and
   * diagrams), so a row that changed is estimated again until drawn. `heightsVersion` says when
   * they changed.
   */
  // Not reactive itself: `heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredRows = new Map<number, { rowKey: string; height: number }>();
  let heightsVersion = $state(0);

  const rows = $derived(cardRows(dashboard.shownDiagrams, columns));
  const rowKeys = $derived(
    rows.map((row) => `${columns}:${row.map((diagram) => diagram.id).join(" ")}`),
  );
  const offsets = $derived.by(() => {
    void heightsVersion;
    const heights: (number | undefined)[] = rowKeys.map((rowKey, rowIndex) => {
      const measured = measuredRows.get(rowIndex);
      return measured && measured.rowKey === rowKey ? measured.height : undefined;
    });
    const measuredHeights = heights.filter((height) => height !== undefined);
    // Rows not drawn yet take the average measured row, else the estimate of a card without a
    // description.
    const typicalHeight =
      measuredHeights.length > 0
        ? measuredHeights.reduce((total, height) => total + height, 0) / measuredHeights.length
        : estimatedRowHeight(gridWidth, columns);
    return cardRowOffsets(rows.length, (rowIndex) => heights[rowIndex] ?? typicalHeight);
  });
  const gridWindow = $derived(
    dashboardGridWindow({
      offsets,
      cardCount: dashboard.shownDiagrams.length,
      viewTop,
      viewHeight,
    }),
  );
  const firstDrawnPosition = $derived(gridWindow.startRow * columns);
  const drawnDiagrams = $derived(
    dashboard.shownDiagrams.slice(firstDrawnPosition, gridWindow.endRow * columns),
  );

  /** Reads the part of the grid in view and its columns. */
  function followWindow() {
    if (!gridElement) {
      return;
    }
    const gridBox = gridElement.getBoundingClientRect();
    columns = columnsFor(window.innerWidth);
    if (gridBox.width > 0) {
      gridWidth = gridBox.width;
    }
    viewTop = Math.max(0, -gridBox.top);
    viewHeight = Math.max(0, window.innerHeight - Math.max(0, gridBox.top));
  }

  /** Keeps a drawn card's row height; the cards of one row share it. True when it changed. */
  function measureRow(item: Element): boolean {
    const rowIndex = Number((item as HTMLElement).dataset.rowIndex);
    const rowKey = rowKeys[rowIndex];
    const height = item.getBoundingClientRect().height;
    // A card being taken off, or a page not laid out, measures nothing to keep.
    if (rowKey === undefined || height === 0) {
      return false;
    }
    const known = measuredRows.get(rowIndex);
    if (known && known.rowKey === rowKey && Math.abs(known.height - height) < 0.5) {
      return false;
    }
    measuredRows.set(rowIndex, { rowKey, height });
    return true;
  }

  const cardObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const entry of entries) {
            if (entry.target === gridElement) {
              followWindow();
            } else if (measureRow(entry.target)) {
              hasChanged = true;
            }
          }
          if (hasChanged) {
            heightsVersion += 1;
          }
        });

  onDestroy(() => cardObserver?.disconnect());

  /** Measures a drawn card (an attachment), so the rows not drawn keep the right space. */
  function measured(element: HTMLElement) {
    cardObserver?.observe(element);
    return () => cardObserver?.unobserve(element);
  }

  $effect(() => {
    if (gridElement) {
      const observedGrid = gridElement;
      untrack(followWindow);
      cardObserver?.observe(observedGrid);
      return () => cardObserver?.unobserve(observedGrid);
    }
  });

  // The folders above the grid move it when one comes or goes, which no scroll or resize says.
  $effect(() => {
    void folders?.folders;
    void openFolder;
    void dashboard.view;
    untrack(followWindow);
  });

  // A card that moved to another row (a new sort, a card added or taken off) keeps its size, so
  // the observer stays quiet: measure the drawn rows again after each change.
  $effect(() => {
    void drawnDiagrams;
    void rowKeys;
    untrack(() => {
      if (!gridElement) {
        return;
      }
      let hasChanged = false;
      for (const item of gridElement.children) {
        hasChanged = measureRow(item) || hasChanged;
      }
      if (hasChanged) {
        heightsVersion += 1;
      }
    });
  });

  /**
   * A card's link, star or menu button that gets keyboard focus scrolls into view, so Tab past the
   * last row drawn draws the next one.
   */
  function revealFocusedCard(event: FocusEvent) {
    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
      event.target.scrollIntoView({ block: "nearest" });
    }
  }

  async function startMakeCopy(diagram: DashboardDiagram) {
    MakeCopyDialog ??= (await import("#lib/features/diagrams/make-copy-dialog.svelte")).default;
    diagramToCopy = diagram;
    isMakeCopyOpen = true;
  }

  /** Makes the copy or adds into the chosen diagram; the cards change only once the server saved. */
  async function makeCopy(diagram: DashboardDiagram, choice: MakeCopyChoice) {
    try {
      const { copyIntoDashboardDiagram, makeDashboardCopy } =
        await import("./copy-dashboard-diagram.ts");
      if (choice.target === "new") {
        const teamId = choice.teamId ?? null;
        const copy = await makeDashboardCopy({
          storage: storage.creatingIn(teamId),
          startSession,
          diagram,
        });
        const folderId = await onDiagramMade(copy.id, teamId);
        // The list may show another place, chosen in the dialog or opened meanwhile.
        if (isSamePlace(placeOfTeam(teamId), dashboard.place)) {
          dashboard.add({ ...copy, folderId });
          toast.success(messages.makeCopy.madeOnServer);
        } else {
          const team = accountPlaces.teams.find((candidate) => candidate.id === teamId);
          toast.success(messages.makeCopy.madeIn(team?.name ?? messages.accountPlaces.personal));
        }
        return;
      }
      const target = dashboard.diagrams.find((current) => current.id === choice.diagramId);
      if (!target) {
        throw new StorageError("not_found", "The chosen diagram is no longer listed.");
      }
      // Snapping as this browser remembers it from the editor; loaded here, since the start page
      // needs none of the editor's layout.
      const { LayoutState } = await import("#lib/state/layout-state.svelte.ts");
      dashboard.replace(
        await copyIntoDashboardDiagram({
          storage,
          startSession,
          diagram,
          target,
          onConflict: choice.onConflict,
          gridStep: new LayoutState().gridStep,
        }),
      );
      forgetUnchangedTemplateDiagram(target.id, place);
      toast.success(messages.makeCopyDialog.addedTo(target.name));
    } catch (error) {
      toast.error(messages.makeCopy.notMade, {
        description:
          error instanceof StorageError ? describeCardProblem(error) : (error as Error).message,
      });
    }
  }

  async function startEdit(diagram: DashboardDiagram) {
    EditDiagramDialog ??= (await import("./edit-diagram-dialog.svelte")).default;
    diagramToEdit = diagram;
  }

  /** Saves Edit's name and description; throws the storage's error for the dialog to show. */
  async function saveDiagramDetails(diagramName: string, description: string) {
    if (!diagramToEdit) {
      return;
    }
    const { editDiagramDetails } = await import("./edit-diagram-details.ts");
    const updated = await editDiagramDetails({
      storage,
      startSession,
      diagram: diagramToEdit,
      diagramName,
      description,
    });
    dashboard.replace(updated);
    forgetUnchangedTemplateDiagram(updated.id, place);
    diagramToEdit = null;
  }

  async function deleteDiagram(diagram: DashboardDiagram) {
    try {
      await dashboard.remove(diagram.id);
      await forgetAssistantChats?.ofDiagram(diagram.id);
      forgetUnchangedTemplateDiagram(diagram.id, place);
      diagramToDelete = null;
      toast.success(messages.diagramDeleted(diagram.name));
    } catch (error) {
      // The state takes a card off only after the server deletes it, so the card is still there.
      diagramToDelete = null;
      toast.error(messages.dashboard.deleteFailed, {
        description: describeCardProblem(error),
      });
    }
  }

  async function startLeave(diagram: DashboardDiagram) {
    LeaveDiagramDialog ??= (await import("./leave-diagram-dialog.svelte")).default;
    diagramToLeave = diagram;
  }

  async function leaveDiagram(diagram: DashboardDiagram) {
    try {
      await dashboard.leave(diagram.id);
      toast.success(peopleMessages.leaveDiagram.left(diagram.name));
    } catch (error) {
      toast.error(peopleMessages.leaveDiagram.failed, { description: describeCardProblem(error) });
    }
    diagramToLeave = null;
  }

  onMount(() => {
    // Keeps "Edited 5 minutes ago" current while the page stays open.
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });
</script>

{#if dashboard.isLoading}
  <p class="text-sm text-muted-foreground" role="status">{messages.dashboard.loading}</p>
{:else if dashboard.status === "failed"}
  <div
    class="flex gap-3 rounded-lg border border-destructive/40 bg-card p-4"
    role="alert"
    data-testid="storage-problem"
  >
    <TriangleAlertIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-destructive" />
    <div>
      <p class="font-medium">{messages.dashboard.loadFailedTitle}</p>
      <p class="mt-1 text-sm text-muted-foreground">
        {describeStorageProblem(dashboard.problem ?? "failed", true)}
      </p>
      <Button class="mt-3" variant="outline" size="sm" onclick={() => void dashboard.load()}>
        {messages.dashboard.tryAgain}
      </Button>
    </div>
  </div>
{:else if dashboard.diagrams.length === 0 && dashboard.place.kind === "shared"}
  <!-- After Leave on the last one: a list read anew would show Personal (DM-06.1). -->
  <p class="text-sm text-muted-foreground">{peopleMessages.nothingShared}</p>
{:else if dashboard.diagrams.length === 0 && !hasFolders}
  <DashboardFirstUse
    {onNewDiagram}
    {onImport}
    onNewFolder={folders === null ? undefined : () => folders.openDialog({ kind: "new" })}
  />
{:else}
  <div class="flex flex-col gap-4">
    {#if folders !== null && openFolder !== null}
      <OpenFolderHeading
        foldersState={folders}
        folder={openFolder}
        placePath={pathOfFolder(null)}
      />
    {/if}
    <DashboardToolbar />
    {#if folders !== null && openFolder === null && dashboard.view === "all"}
      <FolderList foldersState={folders} {pathOfFolder} />
    {/if}
    {#if openFolder !== null && dashboard.shownDiagrams.length === 0}
      <p class="text-sm text-muted-foreground" data-empty-folder>
        {openFolder.hasOtherDiagrams ? folderMessages.noneToOpen : folderMessages.emptyFolder}
      </p>
    {:else if dashboard.diagrams.length === 0 && dashboard.view === "all"}
      <DashboardFirstUse {onNewDiagram} {onImport} />
    {:else if dashboard.view === "favorites" && dashboard.shownDiagrams.length === 0}
      <!-- Never the first-use state: this user has diagrams, just none starred (DM-10.3). -->
      <p class="text-sm text-muted-foreground" data-dashboard-no-favorites>
        {messages.dashboard.noFavorites}
      </p>
    {:else}
      <!-- One provider for every card's name and description tooltips (DM-08.4, DM-08.5). -->
      <Tooltip.Provider>
        <!-- The rows not drawn are the grid's padding; overflow-anchor stays off so the browser
             never moves the scroll when the drawn rows change (DM-01.8). -->
        <ul
          bind:this={gridElement}
          class="grid grid-cols-1 gap-4 [overflow-anchor:none] sm:grid-cols-2 lg:grid-cols-3"
          style:padding-top="{gridWindow.spaceAbove}px"
          style:padding-bottom="{gridWindow.spaceBelow}px"
          aria-label={messages.dashboard.yourDiagrams}
          data-dashboard-grid
          onfocusin={revealFocusedCard}
        >
          {#each drawnDiagrams as diagram, drawnPosition (diagram.id)}
            {@const position = firstDrawnPosition + drawnPosition}
            <li
              aria-setsize={dashboard.shownDiagrams.length}
              aria-posinset={position + 1}
              data-row-index={Math.floor(position / columns)}
              {@attach measured}
            >
              <DiagramCard
                {diagram}
                {now}
                onDelete={(chosen) => (diagramToDelete = chosen)}
                onEdit={(chosen) => void startEdit(chosen)}
                onMakeCopy={(chosen) => void startMakeCopy(chosen)}
                onLeave={dashboard.place.kind === "shared"
                  ? (chosen) => void startLeave(chosen)
                  : undefined}
                folders={cardMoves.folders}
                onPutInFolder={(chosen, folder) => void cardMoves.putInFolder(chosen, folder)}
                onMove={cardMoves.targetsOf(diagram).length > 0
                  ? (chosen) => void cardMoves.ask(chosen)
                  : undefined}
              />
            </li>
          {/each}
        </ul>
      </Tooltip.Provider>
    {/if}
  </div>
{/if}

<svelte:window onscroll={followWindow} onresize={followWindow} />

<DeleteDiagramDialog
  diagram={diagramToDelete}
  description={messages.dashboard.deleteDescription}
  onClose={() => (diagramToDelete = null)}
  onDelete={deleteDiagram}
/>

{#if folders !== null}
  <FolderDialogs foldersState={folders} />
{/if}

{#if EditDiagramDialog}
  <EditDiagramDialog
    diagram={diagramToEdit}
    onClose={() => (diagramToEdit = null)}
    onSave={saveDiagramDetails}
  />
{/if}

{#if LeaveDiagramDialog}
  <LeaveDiagramDialog
    diagram={diagramToLeave}
    onClose={() => (diagramToLeave = null)}
    onLeave={leaveDiagram}
  />
{/if}

{#if cardMoves.Dialog}
  <cardMoves.Dialog
    asked={cardMoves.asked}
    onClose={() => cardMoves.close()}
    onMoved={(asked, target) => cardMoves.finish(asked, target)}
    {onSignedOut}
    onReturnFocus={(event) => cardMoves.returnFocus(event)}
  />
{/if}

{#if MakeCopyDialog && diagramToCopy}
  {@const copySource = diagramToCopy}
  <MakeCopyDialog
    isOpen={isMakeCopyOpen}
    onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
    diagramName={copySource.name}
    diagrams={copyTargets}
    currentDiagramId={copySource.id}
    {accountPlaces}
    onMakeCopy={(choice) => {
      isMakeCopyOpen = false;
      void makeCopy(copySource, choice);
    }}
  />
{/if}
