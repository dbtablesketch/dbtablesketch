<script lang="ts">
  // The invitations to the instance that nobody has used yet, with Revoke (SV-10.2) and, with email
  // on, how their mail stands and Send again (TM-09.4).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import InvitationActions, {
    invitationActionsId,
  } from "#lib/features/teams/invitation-actions.svelte";
  import InvitationMailStatus from "#lib/features/teams/invitation-mail-status.svelte";
  import SendAgainDialog from "#lib/features/teams/send-again-dialog.svelte";
  import { describeReleaseDate } from "#lib/features/settings/update-check-text.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";
  import type { PendingInvitation } from "#lib/server-api/teams-client.ts";

  import type { InstanceInvitationsState } from "./instance-invitations-state.svelte.ts";

  let { invitationsState }: { invitationsState: InstanceInvitationsState } = $props();

  const teamLabels = messages.teamSettings;
  const view = $derived(invitationsState.view);
  let heading = $state<HTMLElement | null>(null);
  /** Stays while its dialog fades out. */
  let sentAgainInvitation = $state.raw<PendingInvitation | null>(null);
  let isSendAgainOpen = $state(false);

  async function moveFocusFromLostButton() {
    await tick();
    if (document.activeElement === document.body) {
      heading?.focus();
    }
  }

  async function revoke(invitation: PendingInvitation) {
    await invitationsState.revoke(invitation);
    await moveFocusFromLostButton();
  }

  async function loadAgain() {
    await invitationsState.load();
    await moveFocusFromLostButton();
  }
</script>

<section
  class="mt-6 rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="pending-invitations-heading"
>
  <h2
    bind:this={heading}
    id="pending-invitations-heading"
    tabindex="-1"
    class="text-lg font-semibold tracking-tight outline-none"
  >
    {teamLabels.invitations}
  </h2>
  {#if invitationsState.revokeProblem !== null}
    <div class="mt-4"><FormProblem lines={[invitationsState.revokeProblem]} /></div>
  {/if}
  {#if view.kind === "loading"}
    <p class="mt-1 text-sm text-muted-foreground">{teamLabels.loading}</p>
  {:else if view.kind === "failed"}
    <div class="mt-4 grid gap-3">
      <FormProblem lines={[labels.invitationsFailed, view.reason]} />
      <div>
        <Button variant="outline" onclick={() => void loadAgain()}>{labels.tryAgain}</Button>
      </div>
    </div>
  {:else if view.invitations.length === 0}
    <p class="mt-1 text-sm text-muted-foreground">{teamLabels.noInvitations}</p>
  {:else}
    <ul class="mt-4 divide-y rounded-md border text-sm" aria-label={teamLabels.invitations}>
      {#each view.invitations as invitation (invitation.id)}
        <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
          <div class="min-w-0 flex-1 basis-40">
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="min-w-0 font-medium wrap-anywhere">{invitation.email}</span>
              <InvitationMailStatus
                status={invitation.emailStatus}
                isEmailOn={invitationsState.isEmailOn}
              />
            </p>
            <p class="wrap-anywhere text-muted-foreground">
              {labels.invitationDetails(
                invitation.inviterName,
                describeReleaseDate(invitation.expiresAt),
              )}
            </p>
          </div>
          <InvitationActions
            {invitation}
            isEmailOn={invitationsState.isEmailOn}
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
  <p class="sr-only" role="status" data-testid="invitation-notice">
    {invitationsState.revokedEmail === null
      ? ""
      : teamLabels.revoked(invitationsState.revokedEmail)}
  </p>
</section>

{#if sentAgainInvitation !== null}
  {@const invitation = sentAgainInvitation}
  <SendAgainDialog
    email={invitation.email}
    bind:isOpen={isSendAgainOpen}
    isEmailOn={invitationsState.isEmailOn}
    sendAgain={() => invitationsState.sendAgain(invitation)}
    onClosed={() => {
      // The invitation may be gone meanwhile.
      (document.getElementById(invitationActionsId(invitation.id)) ?? heading)?.focus();
      void invitationsState.readMailStatusAgain();
    }}
  />
{/if}
