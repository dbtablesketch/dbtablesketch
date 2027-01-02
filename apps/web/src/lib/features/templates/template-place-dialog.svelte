<script lang="ts">
  // Where a template's diagram goes (TP-01.7), asked on a server of a person in a team, as New
  // diagram asks it (DM-06.3): the place shown on the dashboard is chosen first. Create waits for the
  // page's answer, and a reason it was not created shows here, with the chosen place kept.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountPlaceField from "#lib/features/diagrams/account-place-field.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import type { AccountPlaceChoices } from "#lib/storage/account-place.ts";

  import type { DiagramTemplate } from "./diagram-templates.ts";

  type Props = {
    /** The chosen template; null while nothing is asked. */
    template: DiagramTemplate | null;
    accountPlaces: AccountPlaceChoices;
    onClose: () => void;
    /** Resolves null when the diagram was created, or the reason it was not. */
    onCreate: (template: DiagramTemplate, teamId: string | null) => Promise<string | null>;
  };

  let { template, accountPlaces, onClose, onCreate }: Props = $props();
  const labels = messages.newDiagramDialog;

  // Both start fresh each time a template is chosen.
  let teamId = $derived.by<string | null>(() => {
    void template;
    return accountPlaces.firstTeamId;
  });
  let problem = $derived.by<string | null>(() => {
    void template;
    return null;
  });
  let isCreating = $state(false);

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!template || isCreating) {
      return;
    }
    isCreating = true;
    problem = null;
    try {
      problem = await onCreate(template, teamId);
    } finally {
      isCreating = false;
    }
  }
</script>

<Dialog.Root
  open={template !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={create}>
      <Dialog.Header>
        <Dialog.Title>{messages.templates.placeTitle(template?.name ?? "")}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {messages.templates.placeDescription}
        </Dialog.Description>
      </Dialog.Header>
      <AccountPlaceField id="template-place" choices={accountPlaces} bind:teamId />
      {#if problem}
        <div class="rounded-md border border-destructive/40 px-3 py-2 text-sm" role="alert">
          <p class="font-medium text-destructive">{messages.launchpad.notCreated}</p>
          <p class="mt-0.5 text-muted-foreground">{problem}</p>
        </div>
      {/if}
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={isCreating}>
          {isCreating ? messages.templates.creating : labels.create}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
