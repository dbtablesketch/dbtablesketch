<script lang="ts">
  // The dialogs of the dashboard's folders: a new one (DM-02.1), another name, and the question before
  // one is deleted, which says that its diagrams stay (DM-02.6).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";

  import FolderNameForm from "./folder-name-form.svelte";
  import type { FoldersState } from "./folders-state.svelte.ts";

  let { foldersState }: { foldersState: FoldersState } = $props();

  const labels = folderMessages.dialog;
  const dialog = $derived(foldersState.dialog);

  /**
   * The folder just made gets the focus, else the menu the dialog came from. A deleted folder has
   * neither, and the place switcher is always there.
   */
  function returnFocus(event: Event) {
    event.preventDefault();
    const folderId = dialog === null || dialog.kind === "new" ? null : dialog.folder.id;
    const selectors = [
      foldersState.madeFolderId === null
        ? null
        : `[data-folder="${CSS.escape(foldersState.madeFolderId)}"]`,
      folderId === null ? null : `[data-folder-menu-button="${CSS.escape(folderId)}"]`,
      "[data-new-folder-button]",
      "[data-place-switcher]",
    ];
    for (const selector of selectors) {
      const element = selector === null ? null : document.querySelector<HTMLElement>(selector);
      if (element) {
        element.focus();
        return;
      }
    }
  }
</script>

{#snippet header(title: string, description: string)}
  <Dialog.Header>
    <Dialog.Title class="wrap-anywhere">{title}</Dialog.Title>
    <Dialog.Description class="text-sm text-muted-foreground">{description}</Dialog.Description>
  </Dialog.Header>
  {#if foldersState.problem}
    <FormProblem lines={[foldersState.problem]} />
  {/if}
{/snippet}

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => foldersState.isDialogOpen,
    (isOpen) => {
      if (!isOpen) {
        foldersState.closeDialog();
      }
    }
  }
>
  <Dialog.Content onCloseAutoFocus={returnFocus}>
    {#if dialog?.kind === "new"}
      {@render header(folderMessages.newFolder, labels.newDescription)}
      <FolderNameForm {foldersState} folder={null} />
    {:else if dialog?.kind === "rename"}
      {@render header(labels.renameTitle(dialog.folder.name), labels.renameDescription)}
      <FolderNameForm {foldersState} folder={dialog.folder} />
    {:else if dialog?.kind === "delete"}
      {@const { folder, diagramCount } = dialog}
      {@render header(
        labels.deleteTitle(folder.name),
        labels.deleteText(diagramCount, folder.hasOtherDiagrams),
      )}
      <Dialog.Footer>
        <Button
          variant="outline"
          disabled={foldersState.isBusy}
          onclick={() => foldersState.closeDialog()}>{labels.cancel}</Button
        >
        <Button
          variant="destructive"
          disabled={foldersState.isBusy}
          aria-busy={foldersState.isBusy}
          onclick={() => void foldersState.delete(folder)}>{folderMessages.delete}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
