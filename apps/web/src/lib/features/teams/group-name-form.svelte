<script lang="ts">
  // A group's name: for a new group, with its default level, or a new name for one (TM-05.2).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { ListedUserGroup } from "#lib/server-api/teams-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import DefaultLevelChoice from "./default-level-choice.svelte";
  import { defaultLevelName } from "./default-levels.ts";
  import type { TeamGroupsState } from "./team-groups-state.svelte.ts";

  type Props = {
    groupsState: TeamGroupsState;
    /** The group to rename; null for a new one. */
    group: ListedUserGroup | null;
  };

  let { groupsState, group }: Props = $props();

  const labels = peopleMessages.teamGroups;
  // The form is made anew each time its dialog opens.
  // svelte-ignore state_referenced_locally
  let name = $state(group?.name ?? "");
  let defaultLevel = $state<AccessLevel | null>(null);
  let nameInput = $state<HTMLInputElement | null>(null);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await (group === null
      ? groupsState.create(name, defaultLevel)
      : groupsState.rename(group, name));
    await tick();
    if (groupsState.nameError !== null) {
      nameInput?.focus();
    }
  }
</script>

<form class="grid gap-4" onsubmit={save} novalidate>
  <AccountFormField
    id="group-name"
    label={labels.name}
    autocomplete="off"
    bind:value={name}
    bind:input={nameInput}
    error={groupsState.nameError}
  />
  {#if group === null}
    <div class="grid justify-items-start gap-1.5">
      <p class="text-sm font-medium">{labels.defaultLevel}</p>
      <DefaultLevelChoice
        id="new-group-level"
        level={defaultLevel}
        label={labels.defaultLevelIs(defaultLevelName(defaultLevel))}
        onChoose={(level) => (defaultLevel = level)}
      />
    </div>
  {/if}
  <Dialog.Footer>
    <Button variant="outline" onclick={() => groupsState.closeDialog()}
      >{messages.teamSettings.cancel}</Button
    >
    <Button
      type="submit"
      disabled={groupsState.isBusy || (group !== null && name.trim() === group.name)}
      aria-busy={groupsState.isBusy}>{group === null ? labels.create : labels.save}</Button
    >
  </Dialog.Footer>
</form>
