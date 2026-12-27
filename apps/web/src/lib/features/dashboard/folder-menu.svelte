<script lang="ts">
  // What can be done with a folder (DM-02.2): Rename and Delete, on its tile and beside its name once
  // it is open. Every member of a team may do both (row B2).
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import type { Folder } from "#lib/server-api/folders-client.ts";

  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import type { FoldersState } from "./folders-state.svelte.ts";

  type Props = { foldersState: FoldersState; folder: Folder };

  let { foldersState, folder }: Props = $props();

  const dashboard = useDashboardState();

  function askToDelete() {
    const diagramCount = dashboard.countInFolder(folder.id);
    foldersState.openDialog({ kind: "delete", folder, diagramCount });
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant="ghost"
        size="icon-sm"
        class="shrink-0 text-muted-foreground"
        aria-label={folderMessages.folderActions(folder.name)}
        data-folder-menu-button={folder.id}
      >
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="end" class="w-40">
    <DropdownMenu.Item onSelect={() => foldersState.openDialog({ kind: "rename", folder })}>
      {folderMessages.rename}
    </DropdownMenu.Item>
    <DropdownMenu.Separator />
    <DropdownMenu.Item variant="destructive" onSelect={askToDelete}>
      {folderMessages.delete}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
