<script lang="ts">
  // A folder's name: for a new folder, or another one for a folder there is (DM-02.1).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import type { Folder } from "#lib/server-api/folders-client.ts";

  import type { FoldersState } from "./folders-state.svelte.ts";

  type Props = {
    foldersState: FoldersState;
    /** The folder to rename; null for a new one. */
    folder: Folder | null;
  };

  let { foldersState, folder }: Props = $props();

  const labels = folderMessages.dialog;
  // The form is made anew each time its dialog opens.
  // svelte-ignore state_referenced_locally
  let name = $state(folder?.name ?? "");
  let nameInput = $state<HTMLInputElement | null>(null);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await (folder === null ? foldersState.create(name) : foldersState.rename(folder, name));
    await tick();
    if (foldersState.nameError !== null) {
      nameInput?.focus();
    }
  }
</script>

<form class="grid gap-4" onsubmit={save} novalidate>
  <AccountFormField
    id="folder-name"
    label={labels.name}
    autocomplete="off"
    bind:value={name}
    bind:input={nameInput}
    error={foldersState.nameError}
  />
  <Dialog.Footer>
    <Button
      variant="outline"
      disabled={foldersState.isBusy}
      onclick={() => foldersState.closeDialog()}>{labels.cancel}</Button
    >
    <Button
      type="submit"
      disabled={foldersState.isBusy || (folder !== null && name.trim() === folder.name)}
      aria-busy={foldersState.isBusy}>{folder === null ? labels.create : labels.save}</Button
    >
  </Dialog.Footer>
</form>
