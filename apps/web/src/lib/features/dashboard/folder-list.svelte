<script lang="ts">
  // The folders of the place above its cards (DM-02.4), each a link to its own address with how many
  // diagrams the person can open in it (DM-02.5). A place without folders shows nothing here.
  import FolderIcon from "@lucide/svelte/icons/folder";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { folderMessages } from "#lib/i18n/folder-messages.ts";

  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import FolderMenu from "./folder-menu.svelte";
  import type { FoldersState } from "./folders-state.svelte.ts";

  type Props = {
    foldersState: FoldersState;
    /** The address of a folder of the place shown. */
    pathOfFolder: (folderId: string) => string;
  };

  let { foldersState, pathOfFolder }: Props = $props();

  const dashboard = useDashboardState();
</script>

{#if foldersState.status === "failed"}
  <div class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" role="alert">
    <p>{folderMessages.loadFailed}</p>
    <Button variant="outline" size="sm" onclick={() => void foldersState.readAgain()}>
      {folderMessages.tryAgain}
    </Button>
  </div>
{:else if foldersState.folders.length > 0}
  <section aria-labelledby="folders-heading">
    <h3 id="folders-heading" class="text-sm font-medium">{folderMessages.folders}</h3>
    <ul
      class="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3"
      aria-labelledby="folders-heading"
    >
      {#each foldersState.folders as folder (folder.id)}
        <li
          class="relative flex items-center gap-1 rounded-lg border bg-card pr-1.5 shadow-sm transition focus-within:border-blueprint/60 hover:border-blueprint/60"
        >
          <!-- eslint-disable svelte/no-navigation-without-resolve -- the page's own address, resolved -->
          <a
            href={pathOfFolder(folder.id)}
            class="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 pl-3 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
            data-folder={folder.id}
          >
            <FolderIcon aria-hidden="true" class="size-4 shrink-0 text-blueprint" />
            <span class="min-w-0">
              <span class="block font-medium wrap-anywhere" data-folder-name>{folder.name}</span>
              <span class="block font-mono text-xs text-muted-foreground" data-folder-count>
                {folderMessages.diagramCount(
                  dashboard.countInFolder(folder.id),
                  folder.hasOtherDiagrams,
                )}
              </span>
            </span>
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
          <FolderMenu {foldersState} {folder} />
        </li>
      {/each}
    </ul>
  </section>
{/if}
