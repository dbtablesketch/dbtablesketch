<script lang="ts">
  // The place of the open diagram in Diagram settings, with Move to (DM-06.4), for whoever may move
  // it. The diagram stays open; the way back and Switch diagram then lead to its new place, since this
  // browser remembers that one.
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { moveDiagramMessages } from "#lib/i18n/move-diagram-messages.ts";
  import { AccessClient } from "#lib/server-api/access-client.ts";
  import { TeamsClient, type Team } from "#lib/server-api/teams-client.ts";
  import { placeOfTeam, rememberPlace, type AccountPlace } from "#lib/storage/account-place.ts";

  import MoveDiagramDialog from "./move-diagram-dialog.svelte";
  import type { AskedMove } from "./move-diagram-state.svelte.ts";
  import { moveTargetsOf, type MoveTarget } from "./move-targets.ts";

  type Props = {
    /** The open diagram, which the person has the level admin on. */
    diagram: { id: string; name: string };
    /** Gets the focus when Move to is gone after the move. */
    focusWithoutMove: () => HTMLElement | null;
  };

  let { diagram, focusWithoutMove }: Props = $props();

  const labels = moveDiagramMessages;
  /** Null until it is known, which also hides the field when it cannot be read. */
  let place = $state.raw<AccountPlace | null>(null);
  let teams = $state.raw<readonly Team[]>([]);
  let asked = $state.raw<AskedMove | null>(null);
  let hasMoved = $state(false);
  let moveButton = $state<HTMLElement | null>(null);

  const targets = $derived(place === null ? [] : moveTargetsOf(place, "admin", teams));
  const placeName = $derived.by(() => {
    if (place?.kind !== "team") {
      return messages.accountPlaces.personal;
    }
    const { teamId } = place;
    return teams.find((team) => team.id === teamId)?.name ?? messages.accountPlaces.team;
  });

  onMount(() => {
    void readPlace();
  });

  async function readPlace() {
    try {
      const [accessList, teamsOfPerson] = await Promise.all([
        new AccessClient(messages.accountPages).readAccessList(diagram.id),
        new TeamsClient(messages.accountPages).listTeams(),
      ]);
      teams = teamsOfPerson;
      place = placeOfTeam(accessList.teamId);
    } catch {
      // The settings work without it, and it is read again the next time they open.
    }
  }

  function finish(move: AskedMove, target: MoveTarget) {
    place = placeOfTeam(target.teamId);
    rememberPlace(place);
    hasMoved = true;
    asked = null;
    toast.success(labels.moved(move.diagram.name, target.name));
  }

  /** Whoever is a plain member of the new team cannot move it on, and Move to is gone. */
  function returnFocus(event: Event) {
    event.preventDefault();
    (moveButton?.isConnected ? moveButton : focusWithoutMove())?.focus();
  }
</script>

{#if place !== null && (targets.length > 0 || hasMoved)}
  <div class="grid gap-1.5" data-diagram-place>
    <p class="text-sm font-medium">{labels.place}</p>
    <p class="-mt-1 mb-1 text-xs text-muted-foreground">{labels.placeHint}</p>
    <div class="flex items-center justify-between gap-3">
      <span class="min-w-0 text-sm wrap-anywhere" data-place-name>{placeName}</span>
      {#if targets.length > 0}
        <Button
          bind:ref={moveButton}
          variant="outline"
          size="sm"
          class="shrink-0"
          onclick={() => (asked = { diagram, targets })}
        >
          {labels.moveTo}
        </Button>
      {/if}
    </div>
  </div>
{/if}

<MoveDiagramDialog
  {asked}
  onClose={() => (asked = null)}
  onMoved={finish}
  onReturnFocus={returnFocus}
/>
