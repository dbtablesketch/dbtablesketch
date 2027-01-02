<script lang="ts">
  // The row above the dashboard's cards: All diagrams or Favorites, kept in the URL so a reload,
  // Back and Forward keep it (DM-10.3), New folder (DM-02.1) and the sort menu, remembered in this
  // browser (DM-01.2). Both views are the whole place's, so neither is chosen while a folder is open.
  import ArrowDownUpIcon from "@lucide/svelte/icons/arrow-down-up";
  import FolderPlusIcon from "@lucide/svelte/icons/folder-plus";

  import { goto } from "$app/navigation";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";

  import {
    urlForView,
    useDashboardState,
    type DashboardSort,
    type DashboardView,
  } from "./dashboard-state.svelte.ts";

  const dashboard = useDashboardState();

  const viewChoices: Array<{ view: DashboardView; label: string }> = $derived([
    {
      view: "all",
      label:
        dashboard.place.kind === "team"
          ? folderMessages.allTeamDiagrams
          : messages.dashboard.allDiagrams,
    },
    { view: "favorites", label: messages.dashboard.favorites },
  ]);
  const openFolder = $derived(dashboard.folders?.openFolder ?? null);
  const shownView = $derived(openFolder === null ? dashboard.view : null);
  const canMakeFolder = $derived(
    dashboard.folders !== null && dashboard.place.kind !== "shared" && shownView === "all",
  );

  const sortChoices: Array<{ sort: DashboardSort; label: string }> = [
    { sort: "edited", label: messages.dashboard.sortEdited },
    { sort: "created", label: messages.dashboard.sortCreated },
    { sort: "name", label: messages.dashboard.sortName },
  ];

  const sortLabel = $derived(
    sortChoices.find((choice) => choice.sort === dashboard.sort)?.label ??
      messages.dashboard.sortEdited,
  );

  function isDashboardSort(value: string): value is DashboardSort {
    return sortChoices.some((choice) => choice.sort === value);
  }

  function showView(view: DashboardView) {
    if (view === shownView) {
      return;
    }
    dashboard.rememberShownPlace();
    dashboard.chooseView(view);
    // The page reads the view back from the URL after the navigation, which is the same view. The
    // window's address has the place too, which `page.url` does not (dashboard-start-page.svelte).
    const address = new URL(window.location.href);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    void goto(urlForView(view, address), { reset: false });
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-2" data-dashboard-toolbar>
  <div class="flex items-center gap-1" role="group" aria-label={messages.dashboard.show}>
    {#each viewChoices as choice (choice.view)}
      <Button
        variant={shownView === choice.view ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={shownView === choice.view}
        onclick={() => showView(choice.view)}
      >
        {choice.label}
      </Button>
    {/each}
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {#if canMakeFolder}
      <Button
        variant="outline"
        size="sm"
        onclick={() => dashboard.folders?.openDialog({ kind: "new" })}
        data-new-folder-button
      >
        <FolderPlusIcon aria-hidden="true" />{folderMessages.newFolder}
      </Button>
    {/if}
    <DropdownMenu.Root>
      <!-- The button is named by its visible text, "Sort: Last edited", so speech input can say it. -->
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="sm">
            <ArrowDownUpIcon aria-hidden="true" />
            {messages.dashboard.sortBy(sortLabel)}
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content class="w-40" align="end" aria-label={messages.dashboard.sortDiagrams}>
        <DropdownMenu.RadioGroup
          value={dashboard.sort}
          onValueChange={(value) => {
            if (isDashboardSort(value)) {
              dashboard.chooseSort(value);
            }
          }}
        >
          {#each sortChoices as choice (choice.sort)}
            <DropdownMenu.RadioItem value={choice.sort} closeOnSelect>
              {choice.label}
            </DropdownMenu.RadioItem>
          {/each}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
</div>
