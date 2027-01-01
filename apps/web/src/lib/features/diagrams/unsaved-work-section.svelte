<script lang="ts">
  // Work that was never saved (PG-08.11), above the saved diagrams: each with its name, its number of
  // tables and when it was changed last, a link that opens it again, and Discard, which asks first.
  import FilePenIcon from "@lucide/svelte/icons/file-pen";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { unsavedWorkMessages } from "#lib/i18n/unsaved-work-messages.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { recoverAddress } from "./recover-address.ts";
  import { describeSavedTime } from "./saved-time.ts";
  import type { UnsavedWork } from "./unsaved-work.ts";

  type Props = {
    unsavedWork: readonly UnsavedWork[];
    now: Date;
    onDiscard: (work: UnsavedWork) => Promise<void>;
  };

  let { unsavedWork, now, onDiscard }: Props = $props();

  const labels = unsavedWorkMessages;
  const place = useDiagramPlace();

  let workToDiscard = $state.raw<UnsavedWork | null>(null);
  let isDiscarding = $state(false);

  async function confirmDiscard() {
    if (!workToDiscard || isDiscarding) {
      return;
    }
    isDiscarding = true;
    try {
      await onDiscard(workToDiscard);
      workToDiscard = null;
    } finally {
      isDiscarding = false;
    }
  }
</script>

{#if unsavedWork.length > 0}
  <div class="mb-8" data-unsaved-work>
    <h3 class="text-lg font-semibold tracking-tight">{labels.heading}</h3>
    <p class="mt-1 text-sm text-muted-foreground">{labels.hint}</p>
    <ul
      class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-label={labels.heading}
    >
      {#each unsavedWork as work (work.id)}
        <li>
          <article
            class="group relative flex items-start gap-3 rounded-lg border border-dashed bg-card p-4 shadow-sm transition focus-within:border-blueprint/60 hover:border-blueprint/60 hover:shadow-md"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-md border border-dashed bg-canvas text-muted-foreground"
              aria-hidden="true"
            >
              <FilePenIcon class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <h4 class="truncate font-medium group-hover:text-blueprint">
                <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
                <a
                  href={recoverAddress(place.diagramPath(work.id))}
                  class="rounded-sm after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                >
                  {work.name}
                </a>
                <!-- eslint-enable svelte/no-navigation-without-resolve -->
              </h4>
              <p class="mt-1 font-mono text-xs text-foreground">{labels.notSavedYet}</p>
              <p class="mt-0.5 font-mono text-xs text-muted-foreground">
                {messages.tableCount(work.tableCount)} ·
                <time datetime={work.changedAt}>
                  {labels.changedAgo(describeSavedTime(work.changedAt, now))}
                </time>
              </p>
            </div>
            <span class="rounded border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {messages.dialectNames[work.dialect]}
            </span>
            <button
              type="button"
              class="relative z-10 -my-1 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              aria-label={labels.discardNamed(work.name)}
              title={labels.discard}
              onclick={() => (workToDiscard = work)}
            >
              <Trash2Icon aria-hidden="true" class="size-4" />
            </button>
          </article>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<Dialog.Root
  open={workToDiscard !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      workToDiscard = null;
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.discardTitle(workToDiscard?.name ?? "")}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.discardDescription}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button variant="destructive" disabled={isDiscarding} onclick={confirmDiscard}>
        {labels.discard}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
