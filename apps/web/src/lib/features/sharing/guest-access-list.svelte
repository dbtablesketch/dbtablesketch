<script lang="ts">
  // The guests in Manage access (TM-06.1, TM-06.5): the people outside the team who have access, the
  // invitations nobody has accepted yet with Revoke and, with email on, Send again (TM-09.4), and Invite a guest.
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { describeReleaseDate } from "#lib/features/settings/update-check-text.ts";
  import InvitationActions, {
    invitationActionsId,
  } from "#lib/features/teams/invitation-actions.svelte";
  import InvitationMailStatus from "#lib/features/teams/invitation-mail-status.svelte";
  import SendAgainDialog from "#lib/features/teams/send-again-dialog.svelte";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { GuestInvitation } from "#lib/server-api/access-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import AccessEntryRow from "./access-entry-row.svelte";
  import InviteGuestDialog from "./invite-guest-dialog.svelte";
  import { entryKeyOf, type AccessEntry } from "./people-access-rules.ts";
  import type { PeopleAccess } from "./people-access.svelte.ts";

  type Props = {
    people: PeopleAccess;
    removeButtonId: (entry: AccessEntry) => string;
    onChoose: (entry: AccessEntry, level: AccessLevel | null) => void;
    /** Takes the focus when a guest's row is gone. */
    heading: HTMLElement | null;
  };

  let { people, removeButtonId, onChoose, heading = $bindable(null) }: Props = $props();

  const labels = peopleMessages.guests;
  const sectionId = $props.id();
  let inviteButton = $state<HTMLElement | null>(null);
  let isInviteOpen = $state(false);
  /** What the last Revoke did, for a screen reader. */
  let notice = $state("");
  /** Stays while its dialog fades out. */
  let sentAgainInvitation = $state.raw<GuestInvitation | null>(null);
  let isSendAgainOpen = $state(false);

  async function revoke(invitation: GuestInvitation) {
    notice = "";
    const revoking = people.revoke(invitation);
    // Revoke is gone with the invitation.
    await tick();
    heading?.focus();
    const problem = await revoking;
    if (problem !== null) {
      toast.error(labels.notRevoked, { description: problem });
    } else {
      notice = labels.revoked(invitation.email);
    }
  }
</script>

<section class="grid gap-3" aria-labelledby="{sectionId}-heading">
  <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
    <div class="min-w-0 flex-1 basis-48">
      <h3
        bind:this={heading}
        id="{sectionId}-heading"
        tabindex="-1"
        class="text-sm font-medium outline-none"
      >
        {labels.heading}
      </h3>
      <p class="text-xs text-muted-foreground">{labels.hint}</p>
    </div>
    <Button
      bind:ref={inviteButton}
      variant="outline"
      size="sm"
      onclick={() => (isInviteOpen = true)}>{labels.invite}</Button
    >
  </div>
  <p class="sr-only" role="status">{notice}</p>
  {#if people.guests.length > 0 || people.invitations.length > 0}
    <ul class="divide-y rounded-md border text-sm" aria-labelledby="{sectionId}-heading">
      {#each people.guests as guest (entryKeyOf(guest))}
        <AccessEntryRow
          entry={guest}
          isOneself={false}
          removeButtonId={removeButtonId(guest)}
          {onChoose}
        />
      {/each}
      {#each people.invitations as invitation (invitation.id)}
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
          data-guest-invitation={invitation.email}
        >
          <div class="min-w-0 flex-1 basis-40">
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="min-w-0 font-medium wrap-anywhere">{invitation.email}</span>
              <InvitationMailStatus status={invitation.emailStatus} isEmailOn={people.isEmailOn} />
            </p>
            <p class="text-xs wrap-anywhere text-foreground/80">
              {labels.invitationDetails(
                peopleMessages.manageAccess.levels[invitation.level],
                invitation.inviterName,
                describeReleaseDate(invitation.expiresAt),
              )}
            </p>
          </div>
          <InvitationActions
            {invitation}
            isEmailOn={people.isEmailOn}
            onSendAgain={() => {
              sentAgainInvitation = invitation;
              isSendAgainOpen = true;
            }}
            onRevoke={() => void revoke(invitation)}
          />
        </li>
      {/each}
    </ul>
  {/if}
</section>

<InviteGuestDialog {people} bind:isOpen={isInviteOpen} returnFocus={() => inviteButton?.focus()} />
{#if sentAgainInvitation !== null}
  {@const invitation = sentAgainInvitation}
  <SendAgainDialog
    email={invitation.email}
    bind:isOpen={isSendAgainOpen}
    isEmailOn={people.isEmailOn}
    sendAgain={() => people.sendAgain(invitation)}
    onClosed={() => {
      // The invitation may be gone meanwhile.
      (document.getElementById(invitationActionsId(invitation.id)) ?? heading)?.focus();
      void people.readMailStatusAgain();
    }}
  />
{/if}
