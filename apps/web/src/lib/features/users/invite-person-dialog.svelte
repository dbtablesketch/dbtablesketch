<script lang="ts">
  // Invite a person to the instance (SV-10.2): their email, then the link, which is shown once.
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { describeInvitationLink } from "#lib/features/teams/invitation-link-text.ts";
  import InvitationLink from "#lib/features/teams/invitation-link.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages } from "#lib/i18n/invitation-mail-messages.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";

  import type { InstanceInvitationsState } from "./instance-invitations-state.svelte.ts";

  type Props = {
    invitationsState: InstanceInvitationsState;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { invitationsState, onClosed }: Props = $props();

  const teamLabels = messages.teamSettings;
  let email = $state("");
  let emailInput = $state<HTMLInputElement | null>(null);
  const madeInvitation = $derived(invitationsState.madeInvitation);
  /** The link is there once, so only Done closes it, not a stray click or Escape. */
  const hasLink = $derived(madeInvitation !== null);

  async function invite(event: SubmitEvent) {
    event.preventDefault();
    await invitationsState.invite(email);
    await tick();
    if (invitationsState.emailError !== null) {
      emailInput?.focus();
    }
  }
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => invitationsState.isDialogOpen,
    (isOpen) => {
      if (!isOpen) {
        invitationsState.closeDialog();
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
      if (hasLink) {
        void invitationsState.readMailStatusAgain();
      }
      email = "";
      invitationsState.forgetDialog();
      onClosed();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{hasLink ? teamLabels.linkTitle : labels.invite}</Dialog.Title>
      <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground" aria-live="polite">
        {madeInvitation === null
          ? invitationsState.isEmailOn
            ? invitationMailMessages.inviteToInstanceDescription
            : labels.inviteDescription
          : describeInvitationLink(madeInvitation, invitationsState.isEmailOn)}
      </Dialog.Description>
    </Dialog.Header>
    {#if madeInvitation !== null}
      <InvitationLink link={madeInvitation.link} onDone={() => invitationsState.closeDialog()} />
    {:else}
      {#if invitationsState.inviteProblem !== null}
        <FormProblem lines={[invitationsState.inviteProblem]} />
      {/if}
      <form class="grid gap-4" onsubmit={invite} novalidate>
        <AccountFormField
          id="invited-email"
          type="email"
          label={teamLabels.email}
          autocomplete="off"
          bind:value={email}
          bind:input={emailInput}
          error={invitationsState.emailError}
        />
        <Dialog.Footer>
          <Button
            variant="outline"
            disabled={invitationsState.isInviting}
            onclick={() => invitationsState.closeDialog()}>{labels.cancel}</Button
          >
          <Button
            type="submit"
            disabled={invitationsState.isInviting}
            aria-busy={invitationsState.isInviting}
            >{invitationsState.isEmailOn
              ? invitationMailMessages.sendInvitation
              : teamLabels.makeLink}</Button
          >
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
