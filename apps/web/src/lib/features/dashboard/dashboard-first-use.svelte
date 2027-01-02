<script lang="ts">
  // The dashboard of a user with no diagrams yet (DM-01.4): what to do first, with New diagram and
  // Import (the launchpad with Import SQL chosen, DM-07.1), and New folder while the place has none.
  import FileInputIcon from "@lucide/svelte/icons/file-input";
  import FolderPlusIcon from "@lucide/svelte/icons/folder-plus";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
    /** Left out where New folder stands elsewhere on the page. */
    onNewFolder?: () => void;
  };

  let { onNewDiagram, onImport, onNewFolder }: Props = $props();
</script>

<div class="rounded-lg border border-dashed bg-card/60 p-8 text-center" data-dashboard-first-use>
  <p class="font-medium">{messages.dashboard.noDiagramsYet}</p>
  <p class="mt-1 text-sm text-muted-foreground">{messages.dashboard.firstUseHint}</p>
  <div class="mt-4 flex flex-wrap justify-center gap-2">
    <Button onclick={onNewDiagram}>
      <PlusIcon aria-hidden="true" />{messages.dashboard.newDiagram}
    </Button>
    <Button variant="outline" onclick={onImport}>
      <FileInputIcon aria-hidden="true" />{messages.dashboard.import}
    </Button>
    {#if onNewFolder}
      <Button variant="ghost" onclick={onNewFolder} data-new-folder-button>
        <FolderPlusIcon aria-hidden="true" />{folderMessages.newFolder}
      </Button>
    {/if}
  </div>
</div>
