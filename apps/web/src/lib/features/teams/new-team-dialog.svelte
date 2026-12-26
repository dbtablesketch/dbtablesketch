<script lang="ts">
  // New team (TM-01.1), from the list of teams and from the dashboard's places (DM-06.1).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import type { TeamListState } from "./team-list-state.svelte.ts";

  type Props = { listState: TeamListState; isOpen: boolean };

  let { listState, isOpen = $bindable() }: Props = $props();

  const labels = messages.teamSettings;
  // Empty each time the dialog opens or closes.
  let name = $derived.by(() => {
    void isOpen;
    return "";
  });
  let nameInput = $state<HTMLInputElement | null>(null);

  function changeOpen(isOpenNow: boolean) {
    if (!isOpenNow && listState.isCreating) {
      return;
    }
    isOpen = isOpenNow;
    listState.clearProblems();
  }

  async function createTeam(event: SubmitEvent) {
    event.preventDefault();
    await listState.create(name);
    await tick();
    if (listState.nameError !== null) {
      nameInput?.focus();
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={createTeam} novalidate>
      <Dialog.Header>
        <Dialog.Title>{labels.newTeam}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.newTeamDescription}
        </Dialog.Description>
      </Dialog.Header>
      {#if listState.problem}
        <FormProblem lines={[listState.problem]} />
      {/if}
      <AccountFormField
        id="new-team-name"
        label={labels.teamName}
        autocomplete="off"
        bind:value={name}
        bind:input={nameInput}
        error={listState.nameError}
      />
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={listState.isCreating} aria-busy={listState.isCreating}>
          {labels.createTeam}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
