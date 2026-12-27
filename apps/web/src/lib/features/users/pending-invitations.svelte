<script lang="ts">
  // The invitations to the instance that nobody has used yet, with Revoke (SV-10.2).
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { describeReleaseDate } from "#lib/features/settings/update-check-text.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";
  import type { PendingInvitation } from "#lib/server-api/teams-client.ts";

  import type { InstanceInvitationsState } from "./instance-invitations-state.svelte.ts";

  let { invitationsState }: { invitationsState: InstanceInvitationsState } = $props();

  const teamLabels = messages.teamSettings;
  const view = $derived(invitationsState.view);
  let heading = $state<HTMLElement | null>(null);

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
            <p class="font-medium wrap-anywhere">{invitation.email}</p>
            <p class="wrap-anywhere text-muted-foreground">
              {labels.invitationDetails(
                invitation.inviterName,
                describeReleaseDate(invitation.expiresAt),
              )}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-label={teamLabels.revokeInvitation(invitation.email)}
            onclick={() => void revoke(invitation)}>{teamLabels.revoke}</Button
          >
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
