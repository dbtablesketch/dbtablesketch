<script lang="ts">
  // The dashboard's places in the design preview (DM-06.1, DM-06.3): the app's own switcher and the
  // dialogs that ask where to save, on sample teams, and the cards of Shared with me with Leave
  // (TM-06.4), or the folders of a place (DM-02), and the offer of the guided tour (NV-10.1). Nothing is
  // asked of a server or kept.
  import CopyIcon from "@lucide/svelte/icons/copy";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import PlaceSwitcher from "#lib/features/dashboard/place-switcher.svelte";
  import LaunchpadDialog from "#lib/features/diagrams/launchpad-dialog.svelte";
  import MakeCopyDialog from "#lib/features/diagrams/make-copy-dialog.svelte";
  import TourCard from "#lib/features/guided-tour/tour-card.svelte";
  import NewTeamDialog from "#lib/features/teams/new-team-dialog.svelte";
  import { TeamListState } from "#lib/features/teams/team-list-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import {
    personalPlace,
    placeKey,
    placeOfTeam,
    sharedPlace,
    type AccountPlace,
    type AccountPlaceChoices,
  } from "#lib/storage/account-place.ts";

  import PreviewFolders from "./preview-folders.svelte";
  import { previewFolderViews, type PreviewFolderView } from "./preview-folders.ts";
  import PreviewSharedCards from "./preview-shared-cards.svelte";
  import { previewTeams } from "./preview-team.ts";

  type Props = {
    viewName: "personal" | "team" | "no-teams" | "shared" | "first-time" | PreviewFolderView;
  };

  let { viewName }: Props = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const hasTeams = openedView !== "no-teams" && openedView !== "first-time";
  const folderView = previewFolderViews.find((folderView) => folderView === openedView);

  let place = $state.raw<AccountPlace>(
    openedView === "team" || openedView === "member-folders"
      ? placeOfTeam(previewTeams[0]?.id ?? null)
      : openedView === "shared"
        ? sharedPlace
        : personalPlace,
  );
  let isNewDiagramOpen = $state(false);
  let isMakeCopyOpen = $state(false);
  let isNewTeamOpen = $state(false);
  /** The guided tour is offered to somebody with no diagram yet (NV-10.1). */
  let isTourOffered = $state(openedView === "first-time");

  function startTour() {
    isTourOffered = false;
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, with a query
    void goto(`${resolve("/d/[id]", { id: "online-shop" })}?show=tour`);
  }

  const teamList = new TeamListState(
    {
      listTeams: async () => (hasTeams ? previewTeams : []),
      createTeam: async (name) => ({ id: `team-${name}`, name, role: "owner" }),
      onCreated: (team) => {
        teamList.add(team);
        isNewTeamOpen = false;
        place = placeOfTeam(team.id);
      },
      onSignedOut: () => {},
    },
    messages.accountPages.unexpectedAnswer,
  );
  void teamList.load();
  const teams = $derived(teamList.view.kind === "ready" ? teamList.view.teams : []);
  const accountPlaces: AccountPlaceChoices = $derived({
    teams,
    firstTeamId: place.kind === "team" ? place.teamId : null,
  });
</script>

<main class="mx-auto grid w-full max-w-5xl gap-4 px-4 py-10 sm:px-6">
  <h1 class="text-3xl font-semibold tracking-tight">{messages.yourDiagrams}</h1>
  <div class="flex flex-wrap gap-2">
    <Button onclick={() => (isNewDiagramOpen = true)}>
      <PlusIcon aria-hidden="true" />{messages.newDiagram}
    </Button>
    <Button variant="outline" onclick={() => (isMakeCopyOpen = true)}>
      <CopyIcon aria-hidden="true" />{messages.makeCopyDialog.title}
    </Button>
  </div>
  {#if isTourOffered}
    <TourCard onStart={startTour} onDecline={() => (isTourOffered = false)} />
  {/if}
  <div>
    <PlaceSwitcher
      {place}
      {teams}
      hasShared={hasTeams}
      onChoose={(chosen) => (place = chosen)}
      onNewTeam={() => (isNewTeamOpen = true)}
    />
  </div>
  {#if place.kind === "shared"}
    <PreviewSharedCards />
  {:else if folderView !== undefined}
    {#key placeKey(place)}
      <PreviewFolders {folderView} {place} onShowPlace={(shown) => (place = shown)} />
    {/key}
  {/if}
</main>

<LaunchpadDialog
  isOpen={isNewDiagramOpen}
  onClose={() => (isNewDiagramOpen = false)}
  onCreate={async ({ teamId }) => {
    place = placeOfTeam(teamId);
    isNewDiagramOpen = false;
    return null;
  }}
  {accountPlaces}
/>
<MakeCopyDialog
  isOpen={isMakeCopyOpen}
  onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
  diagramName={messages.newDiagramDialog.defaultName}
  diagrams={[]}
  currentDiagramId=""
  onMakeCopy={(choice) => {
    isMakeCopyOpen = false;
    if (choice.target === "new") {
      place = placeOfTeam(choice.teamId ?? null);
    }
  }}
  {accountPlaces}
/>
<NewTeamDialog listState={teamList} bind:isOpen={isNewTeamOpen} />
