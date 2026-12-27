<script lang="ts">
  // The dialogs of the page of a team's groups (TM-05.6): a new group, another name, the members, and
  // the question before a group is deleted.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";

  import GroupMembersForm from "./group-members-form.svelte";
  import GroupNameForm from "./group-name-form.svelte";
  import type { TeamGroupsState } from "./team-groups-state.svelte.ts";

  type Props = {
    groupsState: TeamGroupsState;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { groupsState, onClosed }: Props = $props();

  const labels = peopleMessages.teamGroups;
  const dialog = $derived(groupsState.dialog);
</script>

{#snippet header(title: string, description: string)}
  <Dialog.Header>
    <Dialog.Title class="wrap-anywhere">{title}</Dialog.Title>
    <Dialog.Description class="text-sm text-muted-foreground" aria-live="polite">
      {description}
    </Dialog.Description>
  </Dialog.Header>
  <!-- A refusal that closes the dialog stands on the page, so the closing dialog does not say it too. -->
  {#if groupsState.problem && groupsState.isDialogOpen}
    <FormProblem lines={[groupsState.problem]} />
  {/if}
{/snippet}

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => groupsState.isDialogOpen,
    (isOpen) => {
      if (!isOpen) {
        groupsState.closeDialog();
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if dialog?.kind === "new"}
      {@render header(labels.newGroup, labels.newGroupText)}
      <GroupNameForm {groupsState} group={null} />
    {:else if dialog?.kind === "rename"}
      {@render header(labels.renameGroup(dialog.group.name), labels.renameText)}
      <GroupNameForm {groupsState} group={dialog.group} />
    {:else if dialog?.kind === "members"}
      {@render header(labels.membersOf(dialog.group.name), labels.membersText)}
      <GroupMembersForm
        {groupsState}
        group={dialog.group}
        teamMembers={groupsState.view.kind === "ready" ? groupsState.view.members : []}
      />
    {:else if dialog?.kind === "delete"}
      {@const { group, isCounting } = dialog}
      {@render header(
        labels.deleteTitle(group.name),
        isCounting ? labels.countingDiagrams : labels.deleteWarning(group.diagramCount),
      )}
      <Dialog.Footer>
        <Button variant="outline" onclick={() => groupsState.closeDialog()}
          >{messages.teamSettings.cancel}</Button
        >
        <Button
          variant="destructive"
          disabled={isCounting || groupsState.isBusy}
          aria-busy={groupsState.isBusy}
          onclick={() => void groupsState.delete(group)}>{labels.delete}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
