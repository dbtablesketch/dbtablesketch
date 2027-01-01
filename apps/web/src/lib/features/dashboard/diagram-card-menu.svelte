<script lang="ts" module>
  /** A point on the screen the menu can open at, as bits-ui measures an anchor. */
  export type MenuAnchor = { getBoundingClientRect: () => DOMRect };
</script>

<script lang="ts">
  // A card's menu (DM-11.3): Open, Open in a new tab, Edit, Make a copy and Delete, in that order,
  // without Edit and Delete where the person's level does not allow them (TM-03.6), and Leave where
  // the person is a guest (TM-06.4). Move to folder lists the place's folders (DM-02.3), and Move to
  // asks for another place (DM-06.4), each only where there is somewhere to go.
  // On a locked diagram Edit says why it is off (DM-12.8).
  // The card opens the same menu at the pointer on a right-click by setting `anchor` and `open`;
  // with no anchor it opens below its own button. Edit and Make a copy stay disabled until the
  // card is given their handlers.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { goto } from "$app/navigation";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { allowedActionsOf } from "#lib/features/diagrams/access-level-rules.ts";
  import LockedMenuItem from "#lib/features/diagrams/locked-menu-item.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import { moveDiagramMessages } from "#lib/i18n/move-diagram-messages.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { Folder } from "#lib/server-api/folders-client.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  type Props = {
    diagram: DashboardDiagram;
    onDelete: (diagram: DashboardDiagram) => void;
    onEdit?: (diagram: DashboardDiagram) => void;
    onMakeCopy?: (diagram: DashboardDiagram) => void;
    /** Given only where the person is a guest. */
    onLeave?: (diagram: DashboardDiagram) => void;
    /** The folders of the place, which Move to folder lists. */
    folders?: readonly Folder[];
    /** Puts the diagram into the folder, or into none for null. */
    onPutInFolder?: (diagram: DashboardDiagram, folder: Folder | null) => void;
    /** Given only where the person may move the diagram to another place. */
    onMove?: (diagram: DashboardDiagram) => void;
    open?: boolean;
    /** Where the menu opens; null opens it at its button. */
    anchor?: MenuAnchor | null;
    /** Where focus goes when the menu closes; null gives it back to the menu button. */
    focusAfterClose?: HTMLElement | null;
  };

  let {
    diagram,
    onDelete,
    onEdit,
    onMakeCopy,
    onLeave,
    folders = [],
    onPutInFolder,
    onMove,
    open = $bindable(false),
    anchor = $bindable(null),
    focusAfterClose = $bindable(null),
  }: Props = $props();

  // A menu opened from the card's link or star by Shift+F10 gives focus back to that element.
  function returnFocus(event: Event) {
    const focusTarget = focusAfterClose;
    if (focusTarget && focusTarget.isConnected) {
      event.preventDefault();
      focusTarget.focus();
    }
  }

  const place = useDiagramPlace();
  const allowed = $derived(allowedActionsOf(diagram.access));
  const diagramPath = $derived(place.diagramPath(diagram.id));
  /** What Move to folder has chosen for a diagram in none; no folder's id is empty. */
  const noFolderValue = "";

  function putInFolder(folderId: string) {
    const folder = folders.find((candidate) => candidate.id === folderId) ?? null;
    if (folder !== null || folderId === noFolderValue) {
      onPutInFolder?.(diagram, folder);
    }
  }
</script>

<!-- The anchor goes back to the button once the menu has finished closing, so it never jumps
     while it fades out; so does the element focus returns to. -->
<DropdownMenu.Root
  bind:open
  onOpenChangeComplete={(isOpen) => {
    if (!isOpen) {
      anchor = null;
      focusAfterClose = null;
    }
  }}
>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant="ghost"
        size="icon-sm"
        class="bg-card/80 text-muted-foreground opacity-0 backdrop-blur-sm group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-card focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
        aria-label={messages.dashboard.diagramActions}
        data-diagram-menu-button
      >
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content
    align="end"
    class="w-44"
    customAnchor={anchor}
    onCloseAutoFocus={returnFocus}
    data-diagram-menu
  >
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved -->
    <DropdownMenu.Item onSelect={() => void goto(diagramPath)}>
      {messages.dashboard.open}
    </DropdownMenu.Item>
    <DropdownMenu.Item onSelect={() => window.open(diagramPath, "_blank", "noopener")}>
      {messages.dashboard.openInNewTab}
    </DropdownMenu.Item>
    {#if allowed.change && diagram.isLocked}
      <LockedMenuItem label={messages.dashboard.edit} />
    {:else if allowed.change}
      <DropdownMenu.Item disabled={!onEdit} onSelect={() => onEdit?.(diagram)}>
        {messages.dashboard.edit}
      </DropdownMenu.Item>
    {/if}
    <DropdownMenu.Item disabled={!onMakeCopy} onSelect={() => onMakeCopy?.(diagram)}>
      {messages.dashboard.makeCopy}
    </DropdownMenu.Item>
    {#if allowed.change && onPutInFolder !== undefined && folders.length > 0}
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger>{folderMessages.moveToFolder}</DropdownMenu.SubTrigger>
        <!-- Fixed, or a list opened by keyboard takes the focus before it has its position and
             scrolls the page to the top. -->
        <DropdownMenu.SubContent
          class="max-h-(--bits-menu-content-available-height) w-52 max-w-(--bits-menu-content-available-width) overflow-y-auto"
          strategy="fixed"
          aria-label={folderMessages.moveToFolder}
          data-diagram-menu
        >
          <DropdownMenu.RadioGroup
            value={diagram.folderId ?? noFolderValue}
            onValueChange={putInFolder}
          >
            {#each folders as folder (folder.id)}
              <DropdownMenu.RadioItem value={folder.id} closeOnSelect>
                <span class="min-w-0 wrap-anywhere">{folder.name}</span>
              </DropdownMenu.RadioItem>
            {/each}
            <DropdownMenu.Separator />
            <DropdownMenu.RadioItem value={noFolderValue} closeOnSelect>
              {folderMessages.noFolder}
            </DropdownMenu.RadioItem>
          </DropdownMenu.RadioGroup>
        </DropdownMenu.SubContent>
      </DropdownMenu.Sub>
    {/if}
    {#if onMove !== undefined}
      <DropdownMenu.Item onSelect={() => onMove(diagram)}>
        {moveDiagramMessages.moveTo}
      </DropdownMenu.Item>
    {/if}
    {#if allowed.delete}
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => onDelete(diagram)}>
        {messages.dashboard.delete}
      </DropdownMenu.Item>
    {/if}
    {#if onLeave !== undefined}
      <DropdownMenu.Separator />
      <DropdownMenu.Item variant="destructive" onSelect={() => onLeave(diagram)}>
        {peopleMessages.leaveDiagram.menuItem}
      </DropdownMenu.Item>
    {/if}
  </DropdownMenu.Content>
</DropdownMenu.Root>
