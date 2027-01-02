<script lang="ts">
  // The dialogs of a team's page: inviting and the link that comes of it, and the questions before
  // somebody is removed, leaves, lowers their own role or deletes the team.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages } from "#lib/i18n/invitation-mail-messages.ts";

  import DeleteTeamForm from "./delete-team-form.svelte";
  import { describeInvitationLink } from "./invitation-link-text.ts";
  import InvitationLink from "./invitation-link.svelte";
  import InviteForm from "./invite-form.svelte";
  import type { TeamSettingsState } from "./team-settings-state.svelte.ts";

  type Props = {
    teamState: TeamSettingsState;
    teamName: string;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { teamState, teamName, onClosed }: Props = $props();

  const labels = messages.teamSettings;
  const dialog = $derived(teamState.dialog);
  /** The link is there once, so only Done closes it, not a stray click or Escape. */
  const hasLink = $derived(dialog?.kind === "invitation-link");
</script>

{#snippet header(title: string, description: string)}
  <Dialog.Header>
    <Dialog.Title class="break-words">{title}</Dialog.Title>
    <Dialog.Description class="text-sm break-words text-muted-foreground" aria-live="polite">
      {description}
    </Dialog.Description>
  </Dialog.Header>
  <!-- A refusal closes the dialog and stands on the page, so the closing dialog does not say it too. -->
  {#if teamState.problem && teamState.isDialogOpen}
    <FormProblem lines={[teamState.problem]} />
  {/if}
{/snippet}

{#snippet question(title: string, description: string, actionLabel: string, action: () => void)}
  {@render header(title, description)}
  <Dialog.Footer>
    <Button variant="outline" onclick={() => teamState.closeDialog()}>{labels.cancel}</Button>
    <Button
      variant="destructive"
      disabled={teamState.isBusy}
      aria-busy={teamState.isBusy}
      onclick={action}>{actionLabel}</Button
    >
  </Dialog.Footer>
{/snippet}

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => teamState.isDialogOpen,
    (isOpen) => {
      if (!isOpen) {
        teamState.closeDialog();
      }
    }
  }
>
  <Dialog.Content
    showCloseButton={!hasLink}
    interactOutsideBehavior={hasLink ? "ignore" : "close"}
    escapeKeydownBehavior={hasLink ? "ignore" : "close"}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if dialog?.kind === "invite"}
      {@render header(
        labels.inviteTitle,
        teamState.isEmailOn ? invitationMailMessages.inviteDescription : labels.inviteDescription,
      )}
      <InviteForm {teamState} />
    {:else if dialog?.kind === "invitation-link"}
      {@render header(
        labels.linkTitle,
        describeInvitationLink(dialog.invitation, teamState.isEmailOn),
      )}
      <InvitationLink link={dialog.invitation.link} onDone={() => teamState.closeDialog()} />
    {:else if dialog?.kind === "remove"}
      {@const { member } = dialog}
      {@render question(
        labels.removeTitle(member.name),
        labels.removeDescription(member.name, teamName),
        labels.remove,
        () => void teamState.remove(member),
      )}
    {:else if dialog?.kind === "lower-own-role"}
      {@const { member, role } = dialog}
      {@render question(
        labels.lowerOwnRoleTitle(labels.roleNames[role]),
        labels.lowerOwnRoleDescription,
        labels.lowerOwnRole,
        () => void teamState.changeRole(member, role),
      )}
    {:else if dialog?.kind === "leave"}
      {@render question(
        labels.leaveTitle(teamName),
        labels.leaveHint,
        labels.leave,
        () => void teamState.leave(),
      )}
    {:else if dialog?.kind === "only-owner"}
      {@render header(labels.onlyOwnerTitle, labels.onlyOwnerDescription)}
      <Dialog.Footer>
        <Button variant="outline" onclick={() => teamState.closeDialog()}>{labels.close}</Button>
      </Dialog.Footer>
    {:else if dialog?.kind === "delete"}
      {@render header(
        labels.deleteTitle(teamName),
        dialog.isCounting ? labels.countingDiagrams : labels.deleteWarning(dialog.diagramCount),
      )}
      <DeleteTeamForm {teamState} {teamName} isCounting={dialog.isCounting} />
    {/if}
  </Dialog.Content>
</Dialog.Root>
