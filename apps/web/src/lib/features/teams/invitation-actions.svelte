<script lang="ts" module>
  /** The button of an invitation's row, which gets the focus back after a dialog. */
  export const invitationActionsId = (invitationId: string) => `invitation-actions-${invitationId}`;
</script>

<script lang="ts">
  // What can be done with a pending invitation, in the lists of a team, a diagram and the instance:
  // with email on a menu with Send again and Revoke (TM-09.4), otherwise only Revoke (TM-09.2).
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages as labels } from "#lib/i18n/invitation-mail-messages.ts";

  type Props = {
    invitation: { id: string; email: string };
    isEmailOn: boolean;
    onSendAgain: () => void;
    onRevoke: () => void;
  };

  let { invitation, isEmailOn, onSendAgain, onRevoke }: Props = $props();

  const teamLabels = messages.teamSettings;
</script>

{#if isEmailOn}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button
          variant="ghost"
          size="icon-sm"
          {...props}
          id={invitationActionsId(invitation.id)}
          aria-label={labels.actionsFor(invitation.email)}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-40">
      <DropdownMenu.Item onSelect={onSendAgain}>{labels.sendAgain}</DropdownMenu.Item>
      <DropdownMenu.Item variant="destructive" onSelect={onRevoke}
        >{teamLabels.revoke}</DropdownMenu.Item
      >
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{:else}
  <Button
    id={invitationActionsId(invitation.id)}
    variant="outline"
    size="sm"
    aria-label={teamLabels.revokeInvitation(invitation.email)}
    onclick={onRevoke}>{teamLabels.revoke}</Button
  >
{/if}
