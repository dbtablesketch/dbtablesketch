<script lang="ts">
  // Delete somebody's account as the admin (SV-10.5): how many personal diagrams go, a new owner for each
  // team that needs one, and the email typed out. No other team is named, only counted, and a member by
  // their name alone.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";

  import type { UserDeletionState } from "./user-deletion-state.svelte.ts";
  import { nameOf } from "./users-state.svelte.ts";

  type Props = {
    deletionState: UserDeletionState;
    /** The admin, who can take a team over that they are in. */
    ownUserId: string;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { deletionState, ownUserId, onClosed }: Props = $props();

  const formId = $props.id();
  const user = $derived(deletionState.user);
  const view = $derived(deletionState.view);
  const description = $derived.by(() => {
    if (view.kind === "loading") {
      return labels.readingDeletion;
    }
    return view.kind === "ready" ? labels.deleteWarning(view.outlook.personalDiagramCount) : "";
  });

  function deleteUser(event: SubmitEvent) {
    event.preventDefault();
    void deletionState.deleteUser();
  }
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => deletionState.isOpen,
    (isOpen) => {
      if (!isOpen) {
        deletionState.close();
      }
    }
  }
>
  <Dialog.Content
    class="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if user !== null}
      <form class="grid grid-cols-[minmax(0,1fr)] gap-4" onsubmit={deleteUser} novalidate>
        <Dialog.Header>
          <Dialog.Title class="wrap-anywhere">{labels.deleteTitle(nameOf(user))}</Dialog.Title>
          <Dialog.Description
            class="text-sm text-muted-foreground"
            aria-live="polite"
            data-testid="delete-user-warning"
          >
            {description}
          </Dialog.Description>
        </Dialog.Header>
        {#if deletionState.problem !== null}
          <FormProblem lines={[deletionState.problem]} />
        {/if}
        {#if view.kind === "failed"}
          <FormProblem lines={[labels.deletionFailed, view.reason]} />
        {:else if view.kind === "gone"}
          <FormProblem lines={[view.reason]} />
        {:else if view.kind === "ready"}
          {@const { deletedTeamCount, ownerlessTeams } = view.outlook}
          {#if deletedTeamCount > 0}
            <p class="text-sm">{labels.teamsDeleted(deletedTeamCount)}</p>
          {/if}
          {#if ownerlessTeams.length > 0}
            <fieldset class="grid grid-cols-[minmax(0,1fr)] gap-3">
              <legend class="mb-1 text-sm font-medium">{labels.newOwners}</legend>
              <p class="text-xs text-muted-foreground">{labels.newOwnersHint}</p>
              {#each ownerlessTeams as team (team.id)}
                <div class="grid gap-1.5">
                  <Label for="{formId}-{team.id}" class="wrap-anywhere"
                    >{labels.newOwnerOf(team.name)}</Label
                  >
                  <select
                    id="{formId}-{team.id}"
                    class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                    value={deletionState.newOwnerIds[team.id] ?? ""}
                    onchange={(event) =>
                      deletionState.chooseOwner(team.id, event.currentTarget.value)}
                    disabled={deletionState.isDeleting}
                  >
                    <option value="" disabled>{labels.chooseMember}</option>
                    {#each team.members as member (member.id)}
                      <option value={member.id}>
                        {member.name === "" ? labels.memberWithoutName : member.name}
                        {member.id === ownUserId ? labels.you : ""}
                      </option>
                    {/each}
                  </select>
                </div>
              {/each}
            </fieldset>
          {/if}
        {/if}
        {#if view.kind === "loading" || view.kind === "ready"}
          <AccountFormField
            id="delete-user-confirmation"
            label={labels.typeEmail}
            autocomplete="off"
            hint={messages.settingsPages.deleteConfirmationHint(user.email)}
            bind:value={deletionState.confirmation}
            isDisabled={deletionState.isDeleting}
          />
        {/if}
        <Dialog.Footer>
          <Button
            variant="outline"
            disabled={deletionState.isDeleting}
            onclick={() => deletionState.close()}
            >{view.kind === "gone" ? labels.close : labels.cancel}</Button
          >
          {#if view.kind === "failed"}
            <Button onclick={() => void deletionState.readOutlook()}>{labels.tryAgain}</Button>
          {:else if view.kind !== "gone"}
            <Button
              type="submit"
              variant="destructive"
              disabled={!deletionState.canDelete}
              aria-busy={deletionState.isDeleting}>{labels.deleteAccount}</Button
            >
          {/if}
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
