<script lang="ts">
  // The question before a diagram moves to another place (DM-06.4, DM-06.5): where to, how many people
  // lose access, whether its public link stays and how many discussions (DS-06.7) and proposals (PR-01.5)
  // go along, all read before Move works. Open while `asked` is set. The dashboard, Diagram settings and the design
  // preview show it.
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { moveDiagramMessages } from "#lib/i18n/move-diagram-messages.ts";
  import { DiagramPlaceClient } from "#lib/server-api/diagram-place-client.ts";

  import {
    MoveDiagramState,
    type AskedMove,
    type MovePorts,
    type MoveRequests,
  } from "./move-diagram-state.svelte.ts";

  type Props = {
    asked: AskedMove | null;
    onClose: () => void;
    /** The diagram has moved; the dialog is closed by its owner. */
    onMoved: MovePorts["onMoved"];
    onSignedOut?: () => void;
    /** Puts the focus where it goes on; what opened the dialog can be gone. */
    onReturnFocus: (event: Event) => void;
    /** The server's, unless the design preview answers them. */
    requests?: MoveRequests;
  };

  let {
    asked,
    onClose,
    onMoved,
    onSignedOut,
    onReturnFocus,
    requests = new DiagramPlaceClient(messages.accountPages),
  }: Props = $props();

  const labels = moveDiagramMessages;
  const fieldId = $props.id();
  // The dialog is made for one page, so what it was made with never changes.
  const moveState = untrack(
    () =>
      new MoveDiagramState(
        {
          requests,
          onMoved: (move, target) => onMoved(move, target),
          ...(onSignedOut === undefined ? {} : { onSignedOut }),
        },
        messages.accountPages.unexpectedAnswer,
      ),
  );
  const targets = $derived(moveState.asked?.targets ?? []);

  $effect.pre(() => {
    if (asked !== null) {
      const newlyAsked = asked;
      untrack(() => void moveState.start(newlyAsked));
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !moveState.isMoving) {
      onClose();
    }
  }

  function move(event: SubmitEvent) {
    event.preventDefault();
    void moveState.move();
  }
</script>

<!-- Bound by functions, so the dialog stays open while the move runs. -->
<Dialog.Root bind:open={() => asked !== null, changeOpen}>
  <Dialog.Content onCloseAutoFocus={onReturnFocus}>
    <form class="grid min-w-0 gap-4" onsubmit={move} data-move-diagram>
      <Dialog.Header>
        <Dialog.Title class="wrap-anywhere">
          {labels.title(moveState.asked?.diagram.name ?? "")}
        </Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">{labels.text}</Dialog.Description>
      </Dialog.Header>
      <div class="grid gap-1.5">
        <label for={fieldId} class="text-sm font-medium">{labels.moveTo}</label>
        <select
          id={fieldId}
          class="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          disabled={moveState.isMoving}
          bind:value={
            () => moveState.target?.teamId ?? null, (teamId) => void moveState.choose(teamId)
          }
        >
          {#each targets as target (target.teamId)}
            <option value={target.teamId}>{target.name}</option>
          {/each}
        </select>
      </div>
      <div class="grid gap-1 text-sm" role="status" data-move-outlook>
        {#if moveState.outlook !== null}
          <p class="font-medium">{labels.losingAccess(moveState.outlook.losingAccessCount)}</p>
          {#if moveState.target !== null && moveState.target.teamId !== null}
            <p class="wrap-anywhere text-muted-foreground">
              {labels.teamAccess(moveState.target.name)}
            </p>
          {/if}
          {#if moveState.outlook.isPublic}
            <p class="text-muted-foreground">{labels.publicLinkStays}</p>
          {/if}
          {#if moveState.outlook.threadCount + moveState.outlook.canvasThreadCount > 0}
            <p class="text-muted-foreground">
              {labels.discussionsGoAlong(
                moveState.outlook.threadCount,
                moveState.outlook.canvasThreadCount,
              )}
            </p>
          {/if}
          {#if moveState.outlook.proposalCount > 0}
            <p class="text-muted-foreground">
              {labels.proposalsGoAlong(moveState.outlook.proposalCount)}
            </p>
          {/if}
        {:else if moveState.problem === null}
          <p class="text-muted-foreground">{labels.counting}</p>
        {/if}
      </div>
      {#if moveState.problem !== null}
        <FormProblem lines={[moveState.problem]} />
      {/if}
      <Dialog.Footer>
        <Button variant="outline" disabled={moveState.isMoving} onclick={onClose}>
          {labels.cancel}
        </Button>
        <Button type="submit" disabled={!moveState.canMove} aria-busy={moveState.isMoving}>
          {labels.move}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
