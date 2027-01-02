<script lang="ts">
  // Deleting a team after its name is typed out (TM-01.8), as the server compares it: with its
  // capitals, and without the white space around it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import type { TeamSettingsState } from "./team-settings-state.svelte.ts";

  type Props = { teamState: TeamSettingsState; teamName: string; isCounting: boolean };

  let { teamState, teamName, isCounting }: Props = $props();

  const labels = messages.teamSettings;
  let confirmation = $state("");
  const canDelete = $derived(confirmation.trim() === teamName && !isCounting && !teamState.isBusy);

  function deleteTeam(event: SubmitEvent) {
    event.preventDefault();
    if (canDelete) {
      void teamState.deleteTeam(confirmation);
    }
  }
</script>

<form class="grid gap-4" onsubmit={deleteTeam} novalidate>
  <AccountFormField
    id="delete-team-confirmation"
    label={labels.typeName}
    autocomplete="off"
    hint={labels.typeNameHint(teamName)}
    bind:value={confirmation}
  />
  <Dialog.Footer>
    <Button variant="outline" onclick={() => teamState.closeDialog()}>{labels.cancel}</Button>
    <Button type="submit" variant="destructive" disabled={!canDelete} aria-busy={teamState.isBusy}
      >{labels.deleteTeam}</Button
    >
  </Dialog.Footer>
</form>
