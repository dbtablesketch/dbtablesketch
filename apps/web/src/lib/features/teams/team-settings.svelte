<script lang="ts">
  // One team's page (TM-02.6). A member sees the people and Leave team; an admin also renames the
  // team, invites, revokes, removes and changes roles; an owner also makes owners and deletes the
  // team. What the role does not allow is not there. The app and the design preview both show it.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick, type Snippet } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { describeReleaseDate } from "#lib/features/settings/update-check-text.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
  import type { PendingInvitation, TeamMember, TeamRole } from "#lib/server-api/teams-client.ts";

  import InvitationActions, { invitationActionsId } from "./invitation-actions.svelte";
  import InvitationMailStatus from "./invitation-mail-status.svelte";
  import SendAgainDialog from "./send-again-dialog.svelte";
  import TeamDialogs from "./team-dialogs.svelte";
  import type { TeamSettingsState } from "./team-settings-state.svelte.ts";

  type Props = {
    teamState: TeamSettingsState;
    /** The list of the person's teams. */
    teamListHref: string;
    /** The page of the team's groups (TM-05.6). */
    groupsHref: string;
    /** The team's audit log (SV-12.7), which its owners and admins read. */
    auditHref: string;
    /** The API tokens that open the team (AP-01.8), which its owners and admins see. */
    tokensHref: string;
    /** Members from the provider (TM-10.1), shown to whoever runs the team. */
    providerMembers: Snippet;
  };

  let { teamState, teamListHref, groupsHref, auditHref, tokensHref, providerMembers }: Props =
    $props();

  const labels = messages.teamSettings;
  const view = $derived(teamState.view);
  const storedName = $derived(view.kind === "ready" ? view.team.name : "");
  /** The typed name; the stored one again whenever that changes. */
  let name = $derived(storedName);
  let nameInput = $state<HTMLInputElement | null>(null);

  const sectionClass = "rounded-lg border bg-card p-5 shadow-xs sm:p-6";
  const destructiveOutline =
    "border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive";

  /** The button the open dialog came from, which gets the focus back. */
  let openerId = "";
  const roleButtonId = (member: TeamMember) => `role-${member.userId}`;
  const removeButtonId = (member: TeamMember) => `remove-${member.userId}`;

  /** Focuses the button, or the page's heading when the button went with what it was about. */
  function focusButton(buttonId: string) {
    (document.getElementById(buttonId) ?? document.getElementById("team-heading"))?.focus();
  }

  async function rename(event: SubmitEvent) {
    event.preventDefault();
    await teamState.rename(name);
    await tick();
    if (teamState.fieldErrors.name) {
      nameInput?.focus();
    }
  }

  async function chooseRole(member: TeamMember, role: TeamRole) {
    openerId = roleButtonId(member);
    await teamState.chooseRole(member, role);
    await tick();
    // The button is gone when the server refused since the person's own role is lower now.
    if (!teamState.isDialogOpen && document.activeElement === document.body) {
      focusButton(openerId);
    }
  }

  async function revoke(invitation: PendingInvitation) {
    await teamState.revoke(invitation);
    await tick();
    focusButton(invitationActionsId(invitation.id));
  }

  /** Stays while its dialog fades out. */
  let sentAgainInvitation = $state.raw<PendingInvitation | null>(null);
  let isSendAgainOpen = $state(false);

  function finishDialog() {
    focusButton(openerId);
    if (teamState.dialog?.kind === "invitation-link") {
      void teamState.readMailStatusAgain();
    }
  }
</script>

<div class="grid gap-6" data-testid="team-settings">
  <div>
    <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
    <a
      href={teamListHref}
      class="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <ArrowLeftIcon aria-hidden="true" class="size-4" />{labels.allTeams}
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </div>

  {#if teamState.problem && !teamState.isDialogOpen}
    <FormProblem lines={[teamState.problem]} />
  {/if}
  <p
    class={teamState.notice === "" ? "sr-only" : "text-sm text-muted-foreground"}
    role="status"
    data-testid="team-notice"
  >
    {teamState.notice}
  </p>

  {#if view.kind === "loading"}
    <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {:else if view.kind === "not-found"}
    <p class="text-sm">{labels.notFound}</p>
  {:else if view.kind === "failed"}
    <FormProblem lines={[labels.teamFailed, view.reason]} />
    <div>
      <Button variant="outline" onclick={() => void teamState.load()}>{labels.tryAgain}</Button>
    </div>
  {:else}
    <section class={sectionClass} aria-labelledby="team-heading">
      <h2
        id="team-heading"
        tabindex="-1"
        class="text-lg font-semibold tracking-tight break-words outline-none"
      >
        {view.team.name}
      </h2>
      <p class="mt-1 text-sm text-muted-foreground">
        {labels.yourRole(labels.roleNames[view.team.role])}
      </p>
      {#if teamState.canManage}
        <form class="mt-6 grid max-w-md gap-3" onsubmit={rename} novalidate>
          <AccountFormField
            id="team-name"
            label={labels.teamName}
            autocomplete="off"
            bind:value={name}
            bind:input={nameInput}
            error={teamState.isDialogOpen ? null : teamState.fieldErrors.name}
          />
          <div>
            <Button type="submit" disabled={name.trim() === storedName}>{labels.save}</Button>
          </div>
        </form>
      {/if}
    </section>

    <section class={sectionClass} aria-labelledby="members-heading">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="members-heading" class="text-lg font-semibold tracking-tight">
            {labels.members}
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">
            {labels.memberCount(view.members.length)}
          </p>
        </div>
        {#if teamState.canManage}
          <Button
            id="invite"
            onclick={() => {
              openerId = "invite";
              teamState.openDialog({ kind: "invite" });
            }}>{labels.invite}</Button
          >
        {/if}
      </div>
      {#if teamState.canManage && view.members.some( (member) => teamState.isDecidedByProvider(member) )}
        <p class="mt-3 text-sm text-muted-foreground" data-testid="from-provider-hint">
          {singleSignOnMessages.team.fromProviderHint}
        </p>
      {/if}
      <ul class="mt-4 divide-y rounded-md border text-sm">
        {#each view.members as member (member.userId)}
          {@const roles = teamState.rolesFor(member)}
          <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
            <div class="flex min-w-0 flex-1 basis-40 items-start gap-3">
              <PersonAvatar
                name={member.name}
                photoAddress={member.photoAddress ?? null}
                size="medium"
              />
              <div class="min-w-0 flex-1">
                <p class="font-medium break-words">
                  {member.name}
                  {#if member.userId === teamState.ownUserId}
                    <span class="font-normal text-muted-foreground">{labels.you}</span>
                  {/if}
                </p>
                <p class="break-words text-muted-foreground">{member.email}</p>
                {#if member.isFromProvider}
                  <p class="text-xs text-muted-foreground">
                    {singleSignOnMessages.team.fromProvider}
                  </p>
                {/if}
              </div>
            </div>
            <div class="flex items-center gap-2">
              {#if roles.length > 0}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger>
                    {#snippet child({ props })}
                      <Button
                        variant="outline"
                        size="sm"
                        {...props}
                        id={roleButtonId(member)}
                        aria-label={labels.roleOf(member.name, labels.roleNames[member.role])}
                      >
                        {labels.roleNames[member.role]}<ChevronDownIcon aria-hidden="true" />
                      </Button>
                    {/snippet}
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Content align="end" class="w-36" aria-label={labels.role}>
                    <DropdownMenu.RadioGroup
                      value={member.role}
                      onValueChange={(value) => {
                        const role = roles.find((entry) => entry === value);
                        if (role !== undefined) {
                          void chooseRole(member, role);
                        }
                      }}
                    >
                      {#each roles as role (role)}
                        <DropdownMenu.RadioItem value={role} closeOnSelect>
                          {labels.roleNames[role]}
                        </DropdownMenu.RadioItem>
                      {/each}
                    </DropdownMenu.RadioGroup>
                  </DropdownMenu.Content>
                </DropdownMenu.Root>
              {:else}
                <span class="text-muted-foreground">{labels.roleNames[member.role]}</span>
              {/if}
              {#if teamState.canRemove(member)}
                <Button
                  id={removeButtonId(member)}
                  variant="outline"
                  size="sm"
                  aria-label={labels.removeMember(member.name)}
                  onclick={() => {
                    openerId = removeButtonId(member);
                    teamState.openDialog({ kind: "remove", member });
                  }}>{labels.remove}</Button
                >
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>

    <section class={sectionClass} aria-labelledby="groups-heading">
      <h2 id="groups-heading" class="text-lg font-semibold tracking-tight">
        {peopleMessages.teamGroups.heading}
      </h2>
      <p class="mt-1 text-sm text-muted-foreground">{peopleMessages.teamGroups.linkText}</p>
      <div class="mt-4">
        <Button variant="outline" href={groupsHref}>{peopleMessages.teamGroups.link}</Button>
      </div>
    </section>

    {#if teamState.canManage}
      <section class={sectionClass} aria-labelledby="invitations-heading">
        <h2 id="invitations-heading" class="text-lg font-semibold tracking-tight">
          {labels.invitations}
        </h2>
        {#if view.invitations.length === 0}
          <p class="mt-1 text-sm text-muted-foreground">{labels.noInvitations}</p>
        {:else}
          <ul class="mt-4 divide-y rounded-md border text-sm">
            {#each view.invitations as invitation (invitation.id)}
              <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                <div class="min-w-0 flex-1 basis-40">
                  <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="min-w-0 font-medium wrap-anywhere">{invitation.email}</span>
                    <InvitationMailStatus
                      status={invitation.emailStatus}
                      isEmailOn={teamState.isEmailOn}
                    />
                  </p>
                  <p class="break-words text-muted-foreground">
                    {labels.invitationDetails(
                      labels.roleNames[invitation.role],
                      invitation.inviterName,
                      describeReleaseDate(invitation.expiresAt),
                    )}
                  </p>
                </div>
                <InvitationActions
                  {invitation}
                  isEmailOn={teamState.isEmailOn}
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

      {@render providerMembers()}

      <section class={sectionClass} aria-labelledby="team-audit-heading">
        <h2 id="team-audit-heading" class="text-lg font-semibold tracking-tight">
          {messages.settingsPages.auditLog}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">{peopleMessages.teamAudit.linkText}</p>
        <div class="mt-4">
          <Button variant="outline" href={auditHref}>{peopleMessages.teamAudit.link}</Button>
        </div>
      </section>

      <section class={sectionClass} aria-labelledby="team-tokens-heading">
        <h2 id="team-tokens-heading" class="text-lg font-semibold tracking-tight">
          {peopleMessages.teamTokens.heading}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">{peopleMessages.teamTokens.linkText}</p>
        <div class="mt-4">
          <Button variant="outline" href={tokensHref}>{peopleMessages.teamTokens.link}</Button>
        </div>
      </section>
    {/if}

    <section class={sectionClass} aria-labelledby="leave-heading">
      <h2 id="leave-heading" class="text-lg font-semibold tracking-tight">{labels.leave}</h2>
      <p class="mt-1 text-sm text-muted-foreground">{labels.leaveHint}</p>
      <div class="mt-4">
        <Button
          id="leave-team"
          variant="outline"
          onclick={() => {
            openerId = "leave-team";
            teamState.openLeaveDialog();
          }}>{labels.leave}</Button
        >
      </div>
    </section>

    {#if teamState.isOwner}
      <section class={sectionClass} aria-labelledby="delete-team-heading">
        <h2 id="delete-team-heading" class="text-lg font-semibold tracking-tight">
          {labels.deleteTeam}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">{labels.deleteHint}</p>
        <div class="mt-4">
          <Button
            id="delete-team"
            variant="outline"
            class={destructiveOutline}
            onclick={() => {
              openerId = "delete-team";
              void teamState.openDeleteDialog();
            }}>{labels.deleteTeam}</Button
          >
        </div>
      </section>
    {/if}
  {/if}
</div>

<TeamDialogs {teamState} teamName={storedName} onClosed={finishDialog} />
{#if sentAgainInvitation !== null}
  {@const invitation = sentAgainInvitation}
  <SendAgainDialog
    email={invitation.email}
    bind:isOpen={isSendAgainOpen}
    isEmailOn={teamState.isEmailOn}
    sendAgain={() => teamState.sendAgain(invitation)}
    onClosed={() => {
      focusButton(invitationActionsId(invitation.id));
      void teamState.readMailStatusAgain();
    }}
  />
{/if}
