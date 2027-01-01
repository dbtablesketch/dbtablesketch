<script lang="ts">
  // Share in the editor's top bar (SH-02.1), shared by the design preview and the real editor:
  // Manage access for somebody who may change it (TM-03.4), and what a public diagram can be shared
  // with. While the diagram is private its link and Markdown are disabled and a line below them says
  // why, and Embed gives the private embed (SH-05.1). There is no menu for a diagram that is not on
  // the server. On a narrow screen the button is only its icon. Copy as Markdown and Embed open
  // dialogs that are loaded the first time.
  import ShareIcon from "@lucide/svelte/icons/share-2";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";
  import { shareButtonClass } from "./share-button-look.ts";
  import { copyShareLink, shareLinkOf, type EmbeddedDiagram } from "./share-link.ts";

  type Props = {
    access: DiagramAccess;
    diagramId: string;
    diagramName: string;
    /** What the Embed dialog's preview frames in the design preview, which has no real embed. */
    embedPreviewAddresses?: Record<EmbeddedDiagram["visibility"], string>;
  };

  let { access, diagramId, diagramName, embedPreviewAddresses }: Props = $props();

  const menuId = $props.id();
  const reasonId = `${menuId}-reason`;
  let shareButton = $state<HTMLElement | null>(null);
  let EmbedDialog = $state.raw<typeof import("./embed-dialog.svelte").default | null>(null);
  let isEmbedDialogOpen = $state(false);
  let MarkdownDialog = $state.raw<typeof import("./copy-as-markdown-dialog.svelte").default | null>(
    null,
  );
  let isMarkdownDialogOpen = $state(false);

  const disabledReasonId = $derived(access.visibility === "private" ? reasonId : undefined);

  /** Null while a diagram that becomes public has no link yet. */
  const embeddedDiagram = $derived.by((): EmbeddedDiagram | null => {
    if (access.visibility === "private") {
      return { visibility: "private", diagramId };
    }
    return access.shareId === null ? null : { visibility: "public", shareId: access.shareId };
  });

  async function copyLink() {
    if (access.shareId === null) {
      return;
    }
    const isCopied = await copyShareLink(shareLinkOf(access.shareId));
    if (!isCopied && access.allowed.manageAccess) {
      // Its field has the link to copy by hand.
      access.openDialog(shareButton);
    }
  }

  async function openMarkdownDialog() {
    try {
      MarkdownDialog ??= (await import("./copy-as-markdown-dialog.svelte")).default;
      isMarkdownDialogOpen = true;
    } catch {
      toast.error(shareMessages.markdown.notLoaded, { description: shareMessages.tryAgain });
    }
  }

  async function openEmbedDialog() {
    try {
      EmbedDialog ??= (await import("./embed-dialog.svelte")).default;
      isEmbedDialogOpen = true;
    } catch {
      toast.error(shareMessages.embed.notLoaded, { description: shareMessages.tryAgain });
    }
  }
</script>

{#if access.visibility !== null}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      bind:ref={shareButton}
      class={shareButtonClass}
      aria-label={shareMessages.share}
      title={shareMessages.share}
      data-share-button
      data-tour-stop="sharing"
    >
      <ShareIcon aria-hidden="true" class="size-3.5" /><span class="hidden xl:inline"
        >{shareMessages.share}</span
      >
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-60" aria-describedby={disabledReasonId}>
      {#if access.allowed.manageAccess}
        <DropdownMenu.Item onSelect={() => access.openDialog(shareButton)}>
          {shareMessages.manageAccess}
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
      {/if}
      <DropdownMenu.Item
        disabled={access.shareId === null}
        aria-describedby={disabledReasonId}
        onSelect={() => void copyLink()}
      >
        {shareMessages.copyLink}
      </DropdownMenu.Item>
      <DropdownMenu.Item
        disabled={access.shareId === null}
        aria-describedby={disabledReasonId}
        onSelect={() => void openMarkdownDialog()}
      >
        {shareMessages.markdown.menuItem}
      </DropdownMenu.Item>
      {#if disabledReasonId !== undefined}
        <div id={reasonId} class="px-1.5 py-1 text-xs text-muted-foreground">
          {access.allowed.manageAccess ? shareMessages.publicFirst : peopleMessages.publicByManager}
        </div>
      {/if}
      <DropdownMenu.Item
        disabled={embeddedDiagram === null}
        onSelect={() => void openEmbedDialog()}
      >
        {shareMessages.embed.menuItem}
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
  {#if MarkdownDialog !== null && access.shareId !== null}
    <MarkdownDialog
      isOpen={isMarkdownDialogOpen}
      onClose={() => (isMarkdownDialogOpen = false)}
      shareId={access.shareId}
      {diagramName}
      opener={shareButton}
    />
  {/if}
  {#if EmbedDialog !== null && embeddedDiagram !== null}
    <EmbedDialog
      isOpen={isEmbedDialogOpen}
      onClose={() => (isEmbedDialogOpen = false)}
      {embeddedDiagram}
      {diagramName}
      previewAddress={embedPreviewAddresses?.[embeddedDiagram.visibility]}
      opener={shareButton}
    />
  {/if}
{/if}
