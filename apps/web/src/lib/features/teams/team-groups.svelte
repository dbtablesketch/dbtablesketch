<script lang="ts">
  // A team's groups (TM-05.6): each with its members and default level. Owners and admins also make,
  // rename and delete groups and choose who is in them; of Everyone only the default level changes. A
  // member sees the same without the controls. The app and the design preview both show it.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { ListedUserGroup } from "#lib/server-api/teams-client.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import DefaultLevelChoice from "./default-level-choice.svelte";
  import { defaultLevelName } from "./default-levels.ts";
  import GroupDialogs from "./group-dialogs.svelte";
  import type { GroupDialog, TeamGroupsState } from "./team-groups-state.svelte.ts";

  type Props = {
    groupsState: TeamGroupsState;
    /** The team's own page. */
    teamHref: string;
  };

  let { groupsState, teamHref }: Props = $props();

  const labels = peopleMessages.teamGroups;
  const view = $derived(groupsState.view);

  /** The button the open dialog came from, which gets the focus back. */
  let openerId = "";

  /** Focuses the button, or the page's heading when the button went with its group. */
  function focusButton(buttonId: string) {
    (document.getElementById(buttonId) ?? document.getElementById("groups-heading"))?.focus();
  }

  function openDialog(buttonId: string, dialog: GroupDialog) {
    openerId = buttonId;
    groupsState.openDialog(dialog);
  }

  async function chooseLevel(group: ListedUserGroup, level: AccessLevel | null) {
    const notice = labels.defaultLevelChanged(group.name, defaultLevelName(level));
    await groupsState.chooseDefaultLevel(group, level, notice);
    await tick();
    // The button is gone when the server refused since the person's own role is lower now.
    if (document.activeElement === document.body) {
      focusButton(`level-${group.id}`);
    }
  }
</script>

<div class="grid gap-6" data-testid="team-groups">
  <div>
    <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
    <a
      href={teamHref}
      class="inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <ArrowLeftIcon aria-hidden="true" class="size-4 shrink-0" />
      <span class="wrap-anywhere"
        >{view.kind === "ready" ? view.team.name : messages.teamSettings.teams}</span
      >
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </div>

  {#if groupsState.problem && !groupsState.isDialogOpen}
    <FormProblem lines={[groupsState.problem]} />
  {/if}
  <p
    class={groupsState.notice === "" ? "sr-only" : "text-sm wrap-anywhere text-muted-foreground"}
    role="status"
    data-testid="groups-notice"
  >
    {groupsState.notice}
  </p>

  {#if view.kind === "loading"}
    <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {:else if view.kind === "not-found"}
    <p class="text-sm">{messages.teamSettings.notFound}</p>
  {:else if view.kind === "failed"}
    <FormProblem lines={[labels.failed, view.reason]} />
    <div>
      <Button variant="outline" onclick={() => void groupsState.load()}
        >{messages.teamSettings.tryAgain}</Button
      >
    </div>
  {:else}
    <section
      class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
      aria-labelledby="groups-heading"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <h2
          id="groups-heading"
          tabindex="-1"
          class="text-lg font-semibold tracking-tight outline-none"
        >
          {labels.heading}
        </h2>
        {#if groupsState.canManage}
          <Button id="new-group" onclick={() => openDialog("new-group", { kind: "new" })}>
            <PlusIcon aria-hidden="true" />{labels.newGroup}
          </Button>
        {/if}
      </div>
      <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

      <ul class="mt-6 divide-y rounded-md border text-sm">
        {#each view.groups as group (group.id)}
          {@const members = groupsState.membersOf(group)}
          {@const levelName = defaultLevelName(group.defaultLevel)}
          <li class="grid gap-3 px-3 py-3" data-group={group.name}>
            <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <div class="min-w-0 flex-1 basis-40">
                <h3 class="font-medium wrap-anywhere">{group.name}</h3>
                <p class="text-xs text-foreground/80">
                  {labels.memberCount(members.length)}{#if group.isEveryone}. {labels.everyone}{/if}
                </p>
              </div>
              {#if groupsState.canManage && !group.isEveryone}
                <div class="flex flex-wrap gap-2">
                  <Button
                    id={`members-${group.id}`}
                    variant="outline"
                    size="sm"
                    aria-label={labels.changeMembersOf(group.name)}
                    onclick={() => openDialog(`members-${group.id}`, { kind: "members", group })}
                    >{labels.members}</Button
                  >
                  <Button
                    id={`rename-${group.id}`}
                    variant="outline"
                    size="sm"
                    aria-label={labels.renameGroup(group.name)}
                    onclick={() => openDialog(`rename-${group.id}`, { kind: "rename", group })}
                    >{labels.rename}</Button
                  >
                  <Button
                    id={`delete-${group.id}`}
                    variant="outline"
                    size="sm"
                    aria-label={labels.deleteGroup(group.name)}
                    onclick={() => {
                      openerId = `delete-${group.id}`;
                      void groupsState.openDeleteDialog(group);
                    }}>{labels.delete}</Button
                  >
                </div>
              {/if}
            </div>
            {#if members.length === 0}
              <p class="text-xs text-foreground/80">{labels.noMembers}</p>
            {:else}
              <ul class="flex flex-wrap gap-1.5" aria-label={labels.membersOf(group.name)}>
                {#each members as member (member.userId)}
                  <li class="rounded-full border bg-muted px-2 py-0.5 text-xs wrap-anywhere">
                    {member.name}
                  </li>
                {/each}
              </ul>
            {/if}
            {#if groupsState.canManage}
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs text-foreground/80">{labels.defaultLevel}</span>
                <DefaultLevelChoice
                  id={`level-${group.id}`}
                  level={group.defaultLevel}
                  label={labels.defaultLevelOf(group.name, levelName)}
                  onChoose={(level) => void chooseLevel(group, level)}
                />
              </div>
            {:else}
              <p class="text-xs text-foreground/80">{labels.defaultLevelIs(levelName)}</p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<GroupDialogs {groupsState} onClosed={() => focusButton(openerId)} />
