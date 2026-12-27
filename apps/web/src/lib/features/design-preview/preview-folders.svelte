<script lang="ts">
  // The folders of a place in the design preview (DM-02): the app's own toolbar, folders, open folder
  // and dialogs around sample cards, whose menu has Move to folder and Move to (DM-06.4). The open
  // folder is in the address, as in the app.
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { CardMoves } from "#lib/features/dashboard/card-moves.svelte.ts";
  import {
    provideDashboardState,
    viewFromUrl,
  } from "#lib/features/dashboard/dashboard-state.svelte.ts";
  import DashboardToolbar from "#lib/features/dashboard/dashboard-toolbar.svelte";
  import DiagramCard from "#lib/features/dashboard/diagram-card.svelte";
  import FolderDialogs from "#lib/features/dashboard/folder-dialogs.svelte";
  import FolderList from "#lib/features/dashboard/folder-list.svelte";
  import { FoldersState } from "#lib/features/dashboard/folders-state.svelte.ts";
  import OpenFolderHeading from "#lib/features/dashboard/open-folder-heading.svelte";
  import { addressOfFolder, folderOfAddress } from "#lib/features/dashboard/place-address.ts";
  import { addressWithout } from "#lib/features/diagrams/start-page-address.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { AccountPlace } from "#lib/storage/account-place.ts";

  import {
    previewDiagramsIn,
    previewFolderRequests,
    previewMoveRequests,
    type PreviewFolderView,
  } from "./preview-folders.ts";
  import { previewTeams } from "./preview-team.ts";

  type Props = {
    folderView: PreviewFolderView;
    place: AccountPlace;
    onShowPlace: (place: AccountPlace) => void;
  };

  let { folderView, place, onShowPlace }: Props = $props();

  // The page is made anew for each state and place.
  // svelte-ignore state_referenced_locally
  const openedView = folderView;
  // svelte-ignore state_referenced_locally
  const openedPlace = place;
  const now = new Date();

  const folders = new FoldersState(
    {
      ...previewFolderRequests(openedView),
      onDeleted: (folder, wasOpen) => {
        dashboard.forgetFolder(folder.id);
        if (wasOpen) {
          // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address
          void goto(pathOfFolder(null), { replaceState: true, reset: false });
        }
      },
      onSignedOut: () => {},
    },
    messages.accountPages.unexpectedAnswer,
  );
  const dashboard = provideDashboardState(
    {
      listDashboard: async () => previewDiagramsIn(openedView),
      setFavorite: async () => {},
      remove: async () => {},
      leave: async () => {},
    },
    null,
    folders,
  );
  void dashboard.openPlace(openedPlace);
  const cardMoves = new CardMoves({
    dashboard,
    teams: () => previewTeams,
    onShowPlace: (shownPlace) => onShowPlace(shownPlace),
  });

  $effect.pre(() => {
    dashboard.chooseView(viewFromUrl(page.url), folderOfAddress(new URL(page.url.href)));
  });

  function pathOfFolder(folderId: string | null): string {
    const address = addressWithout(page.url.href, ["view"]);
    const { pathname, search } = addressOfFolder(folderId, address);
    return `${pathname}${search}`;
  }
</script>

{#if !dashboard.isLoading}
  <div class="grid gap-4">
    <h2 class="sr-only">{messages.dashboard.yourDiagrams}</h2>
    {#if folders.openFolder !== null}
      <OpenFolderHeading
        foldersState={folders}
        folder={folders.openFolder}
        placePath={pathOfFolder(null)}
      />
    {/if}
    <DashboardToolbar />
    {#if folders.openFolder === null && dashboard.view === "all"}
      <FolderList foldersState={folders} {pathOfFolder} />
    {/if}
    {#if folders.openFolder !== null && dashboard.shownDiagrams.length === 0}
      <p class="text-sm text-muted-foreground" data-empty-folder>
        {folders.openFolder.hasOtherDiagrams
          ? folderMessages.noneToOpen
          : folderMessages.emptyFolder}
      </p>
    {/if}
    <Tooltip.Provider>
      <ul
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label={messages.dashboard.yourDiagrams}
      >
        {#each dashboard.shownDiagrams as diagram (diagram.id)}
          <li>
            <DiagramCard
              {diagram}
              {now}
              onDelete={() => {}}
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
  </div>
{/if}
<FolderDialogs foldersState={folders} />
{#if cardMoves.Dialog}
  <cardMoves.Dialog
    asked={cardMoves.asked}
    onClose={() => cardMoves.close()}
    onMoved={(asked, target) => cardMoves.finish(asked, target)}
    onReturnFocus={(event) => cardMoves.returnFocus(event)}
    requests={previewMoveRequests}
  />
{/if}
