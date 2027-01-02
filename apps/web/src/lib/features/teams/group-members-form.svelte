<script lang="ts">
  // Who is in a group (TM-05.3): everybody in the team with a check box, sent together by Save.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { ListedUserGroup, TeamMember } from "#lib/server-api/teams-client.ts";

  import type { TeamGroupsState } from "./team-groups-state.svelte.ts";

  type Props = {
    groupsState: TeamGroupsState;
    group: ListedUserGroup;
    teamMembers: TeamMember[];
  };

  let { groupsState, group, teamMembers }: Props = $props();

  // The form is made anew each time its dialog opens.
  // svelte-ignore state_referenced_locally
  let chosenUserIds = $state([...group.memberUserIds]);

  function save(event: SubmitEvent) {
    event.preventDefault();
    void groupsState.saveMembers(group, chosenUserIds);
  }
</script>

<form class="grid gap-4" onsubmit={save}>
  <ul class="max-h-[50dvh] divide-y overflow-y-auto rounded-md border text-sm">
    {#each teamMembers as member (member.userId)}
      <li>
        <label class="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent">
          <input
            type="checkbox"
            class="size-4 shrink-0 accent-blueprint"
            value={member.userId}
            bind:group={chosenUserIds}
          />
          <span class="min-w-0">
            <span class="block font-medium wrap-anywhere">{member.name}</span>
            <span class="block text-xs wrap-anywhere text-foreground/80">{member.email}</span>
          </span>
        </label>
      </li>
    {/each}
  </ul>
  <Dialog.Footer>
    <Button variant="outline" onclick={() => groupsState.closeDialog()}
      >{messages.teamSettings.cancel}</Button
    >
    <Button type="submit" disabled={groupsState.isBusy} aria-busy={groupsState.isBusy}
      >{peopleMessages.teamGroups.save}</Button
    >
  </Dialog.Footer>
</form>
