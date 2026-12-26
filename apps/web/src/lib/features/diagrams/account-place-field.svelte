<script lang="ts">
  // Where a new diagram goes on a server (DM-06.3): Personal or one of the person's teams. Whoever is
  // in no team is not asked.
  import { messages } from "#lib/i18n/en.ts";
  import type { AccountPlaceChoices } from "#lib/storage/account-place.ts";

  type Props = {
    id: string;
    choices: AccountPlaceChoices | undefined;
    /** The chosen team; null for Personal. */
    teamId: string | null;
  };

  let { id, choices, teamId = $bindable() }: Props = $props();
  const labels = messages.accountPlaces;
</script>

{#if choices && choices.teams.length > 0}
  <div class="grid gap-1.5">
    <label for={id} class="text-sm font-medium">{labels.saveIn}</label>
    <select
      {id}
      class="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      bind:value={teamId}
    >
      <option value={null}>{labels.personal}</option>
      {#each choices.teams as team (team.id)}
        <option value={team.id}>{team.name}</option>
      {/each}
    </select>
  </div>
{/if}
