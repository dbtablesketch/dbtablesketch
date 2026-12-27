<script lang="ts">
  // The open folder's name above its cards, the way back to the whole place and the folder's menu
  // (DM-02.4).
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import type { Folder } from "#lib/server-api/folders-client.ts";

  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import FolderMenu from "./folder-menu.svelte";
  import type { FoldersState } from "./folders-state.svelte.ts";

  type Props = {
    foldersState: FoldersState;
    folder: Folder;
    /** The address of the whole place. */
    placePath: string;
  };

  let { foldersState, folder, placePath }: Props = $props();

  const dashboard = useDashboardState();
</script>

<div class="flex items-center gap-2" data-open-folder={folder.id}>
  <Button
    variant="ghost"
    size="icon-sm"
    class="shrink-0"
    href={placePath}
    aria-label={folderMessages.backToAll}
    onclick={() => dashboard.rememberShownPlace()}
  >
    <ArrowLeftIcon aria-hidden="true" class="size-4" />
  </Button>
  <h3 class="min-w-0 text-lg font-semibold tracking-tight wrap-anywhere">{folder.name}</h3>
  <FolderMenu {foldersState} {folder} />
</div>
