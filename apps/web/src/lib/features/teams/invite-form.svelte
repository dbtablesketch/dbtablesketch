<script lang="ts">
  // Who is invited, and with which role (TM-01.2).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages } from "#lib/i18n/invitation-mail-messages.ts";
  import type { InvitedRole } from "#lib/server-api/teams-client.ts";

  import type { TeamSettingsState } from "./team-settings-state.svelte.ts";

  let { teamState }: { teamState: TeamSettingsState } = $props();

  const labels = messages.teamSettings;
  const roles: InvitedRole[] = ["member", "admin"];
  let email = $state("");
  let role = $state<InvitedRole>("member");
  let emailInput = $state<HTMLInputElement | null>(null);

  async function invite(event: SubmitEvent) {
    event.preventDefault();
    await teamState.invite(email, role);
    await tick();
    if (teamState.fieldErrors.email) {
      emailInput?.focus();
    }
  }
</script>

<form class="grid gap-4" onsubmit={invite} novalidate>
  <AccountFormField
    id="invited-email"
    type="email"
    label={labels.email}
    autocomplete="off"
    bind:value={email}
    bind:input={emailInput}
    error={teamState.fieldErrors.email}
  />
  <fieldset class="grid gap-1.5">
    <legend class="mb-1.5 text-sm font-medium">{labels.role}</legend>
    {#each roles as choice (choice)}
      <label
        class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
      >
        <input
          type="radio"
          class="sr-only"
          name="invited-role"
          value={choice}
          bind:group={role}
          aria-describedby={`invited-role-${choice}-hint`}
          aria-label={labels.roleNames[choice]}
        />
        <span class="font-medium">{labels.roleNames[choice]}</span>
        <span id={`invited-role-${choice}-hint`} class="text-xs text-muted-foreground"
          >{labels.roleHints[choice]}</span
        >
      </label>
    {/each}
  </fieldset>
  <Dialog.Footer>
    <Button variant="outline" onclick={() => teamState.closeDialog()}>{labels.cancel}</Button>
    <Button type="submit" disabled={teamState.isBusy} aria-busy={teamState.isBusy}
      >{teamState.isEmailOn ? invitationMailMessages.sendInvitation : labels.makeLink}</Button
    >
  </Dialog.Footer>
</form>
