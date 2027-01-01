<script lang="ts">
  // The two marks beside the save status, shared by the real editor and the design preview: the lock
  // of a locked diagram (DM-12.3), which unlocks it for a person who may, and the eye of a tab that is
  // read-only for itself (DM-12.9), which ends that. Each ends its own. The words show where the save
  // status does; on a narrower screen the icons are alone, and screen readers always hear the words.
  import EyeIcon from "@lucide/svelte/icons/eye";
  import LockIcon from "@lucide/svelte/icons/lock";
  import { tick } from "svelte";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import { editorRegionAttribute, focusRegionItself } from "./region-cycle.ts";

  type Props = {
    isDiagramLocked: boolean;
    /** Left out for a person who may not edit: the lock is then no button (DM-12.5). */
    onUnlock?: () => void | Promise<void>;
    isTabReadOnly: boolean;
    onEndReadOnly: () => void;
  };

  let { isDiagramLocked, onUnlock, isTabReadOnly, onEndReadOnly }: Props = $props();
  const labels = editorMessages.diagramLock;

  const markClass =
    "flex h-6 min-w-6 shrink-0 items-center justify-center gap-1 self-center rounded-full border bg-muted px-1 text-xs font-medium whitespace-nowrap text-foreground lg:px-1.5";
  const buttonClass =
    "hover:border-foreground/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

  /** The button goes away with what it ended, once that has happened, so its bar takes the focus. */
  async function endAndKeepFocus(button: HTMLElement, end: () => void | Promise<void>) {
    const region = button.closest<HTMLElement>(`[${editorRegionAttribute}]`);
    await end();
    await tick();
    if (region !== null && !button.isConnected && document.activeElement === document.body) {
      focusRegionItself(region);
    }
  }
</script>

{#if isDiagramLocked}
  {#if onUnlock}
    <button
      type="button"
      class={[markClass, buttonClass]}
      aria-label={labels.lockedUnlock}
      title={labels.unlockHint}
      data-diagram-lock
      onclick={(event) => void endAndKeepFocus(event.currentTarget, onUnlock)}
    >
      <LockIcon aria-hidden="true" class="size-3.5" /><span class="hidden lg:inline"
        >{labels.locked}</span
      >
    </button>
  {:else}
    <span class={markClass} title={labels.diagramIsLocked} data-diagram-lock>
      <LockIcon aria-hidden="true" class="size-3.5" /><span class="max-lg:sr-only"
        >{labels.locked}</span
      ><span class="sr-only">. {labels.diagramIsLocked}</span>
    </span>
  {/if}
{/if}
{#if isTabReadOnly}
  <button
    type="button"
    class={[markClass, buttonClass]}
    aria-label={labels.endReadOnly}
    title={labels.endReadOnlyHint}
    data-tab-read-only
    onclick={(event) => void endAndKeepFocus(event.currentTarget, onEndReadOnly)}
  >
    <EyeIcon aria-hidden="true" class="size-3.5" /><span class="hidden lg:inline"
      >{labels.readOnly}</span
    >
  </button>
{/if}
