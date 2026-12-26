<script lang="ts">
  // /settings/teams: the person's teams with their role in each, and New team (TM-01.1). The app and
  // the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import NewTeamDialog from "./new-team-dialog.svelte";
  import type { TeamListState } from "./team-list-state.svelte.ts";

  type Props = {
    listState: TeamListState;
    /** The address of one team's page. */
    teamAddress: (teamId: string) => string;
  };

  let { listState, teamAddress }: Props = $props();

  const labels = messages.teamSettings;
  const view = $derived(listState.view);

  let isDialogOpen = $state(false);
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="teams-heading"
  data-testid="team-list"
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <h2 id="teams-heading" class="text-lg font-semibold tracking-tight">{labels.teams}</h2>
    {#if view.kind === "ready"}
      <Button onclick={() => (isDialogOpen = true)}>
        <PlusIcon aria-hidden="true" />{labels.newTeam}
      </Button>
    {/if}
  </div>
  <p class="mt-1 text-sm text-muted-foreground">{labels.teamsDescription}</p>

  <div class="mt-6">
    {#if view.kind === "loading"}
      <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
      </p>
    {:else if view.kind === "failed"}
      <div class="grid gap-3">
        <FormProblem lines={[labels.listFailed, view.reason]} />
        <div>
          <Button variant="outline" onclick={() => void listState.load()}>{labels.tryAgain}</Button>
        </div>
      </div>
    {:else if view.teams.length === 0}
      <p class="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        {labels.noTeams}
      </p>
    {:else}
      <ul class="divide-y rounded-md border">
        {#each view.teams as team (team.id)}
          <li class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
            <a
              href={teamAddress(team.id)}
              class="min-w-0 rounded-sm font-medium break-words underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              >{team.name}</a
            >
            <!-- eslint-enable svelte/no-navigation-without-resolve -->
            <span class="shrink-0 text-muted-foreground">{labels.roleNames[team.role]}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</section>

<NewTeamDialog {listState} bind:isOpen={isDialogOpen} />
