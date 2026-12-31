<script lang="ts">
  // The bar above reviewed changes: what they are, how much is added, changed and removed with the
  // signs and colors of the canvas, the layout changes counted at all times (PR-03.4), Previous and
  // Next, and Close and Apply. When nothing can be applied it says why. It wraps on a narrow screen.
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ChangeCounts from "#lib/features/version-history/compare/change-counts.svelte";
  import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ReviewedChanges } from "./reviewed-changes.ts";

  type Props = {
    title: string;
    /** Null until they are worked out. */
    changes: Pick<
      ReviewedChanges,
      "counts" | "layoutChangeCount" | "isEmpty" | "isEditedSince"
    > | null;
    isLoading: boolean;
    /** The change stepped to last, from 0, with its words; null before the first step. */
    currentStep: { index: number; text: string } | null;
    stepCount: number;
    areLayoutChangesShown: boolean;
    onShowLayoutChanges: (areShown: boolean) => void;
    /** Whether what does not change can be hidden (PR-03.3). */
    isHidingOffered?: boolean;
    isUnchangedHidden?: boolean;
    onHideUnchanged?: (isHidden: boolean) => void;
    /** Why Apply is disabled; null when it is not, or only for a moment. */
    refusal: string | null;
    /** What to know beside the changes, such as that the diagram has changed. */
    notice: string | null;
    /** Without it there is no Apply at all, for somebody who may not decide. */
    isApplyOffered?: boolean;
    canApply: boolean;
    isApplying: boolean;
    onPrevious: () => void;
    onNext: () => void;
    onApply: () => void;
    onClose: () => void;
  };

  let {
    title,
    changes,
    isLoading,
    currentStep,
    stepCount,
    areLayoutChangesShown,
    onShowLayoutChanges,
    isHidingOffered = false,
    isUnchangedHidden = false,
    onHideUnchanged,
    refusal,
    notice,
    isApplyOffered = true,
    canApply,
    isApplying,
    onPrevious,
    onNext,
    onApply,
    onClose,
  }: Props = $props();
  const compareLabels = editorMessages.versionHistory.compare;
  const refusalId = $props.id();
</script>

<header
  data-editor-region="change-review-bar"
  aria-label={labels.bar}
  class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b bg-card px-3 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  <h1
    class="max-w-full min-w-0 text-sm font-medium wrap-anywhere"
    data-testid="change-review-title"
  >
    {title}
  </h1>

  {#if changes && !changes.isEmpty}
    <p class="flex flex-wrap items-center text-sm" data-testid="change-review-counts">
      <ChangeCounts counts={changes.counts} />{#if changes.layoutChangeCount > 0}<span
          class="ml-1.5">{` ${labels.layoutChangeCount(changes.layoutChangeCount)}`}</span
        >{/if}
    </p>
    {#if changes.layoutChangeCount > 0}
      <label class="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-blueprint"
          checked={areLayoutChangesShown}
          onchange={(event) => onShowLayoutChanges(event.currentTarget.checked)}
        />
        {labels.showLayoutChanges}
      </label>
    {/if}
    {#if isHidingOffered}
      <label class="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-blueprint"
          checked={isUnchangedHidden}
          onchange={(event) => onHideUnchanged?.(event.currentTarget.checked)}
        />
        {labels.hideUnchanged}
      </label>
    {/if}
    {#if changes.isEditedSince}
      <p class="text-sm font-medium" data-testid="change-review-edited-since">
        {labels.editedSinceNote}
      </p>
    {/if}
  {/if}

  <!-- Always there, so a screen reader hears each step. -->
  <p
    role="status"
    class="min-w-0 grow basis-48 text-sm wrap-anywhere text-muted-foreground"
    data-testid="change-review-step"
  >
    {#if isLoading}
      {labels.loading}
    {:else if currentStep}
      <span class="tabular-nums">{compareLabels.position(currentStep.index + 1, stepCount)}</span>:
      <span class="text-foreground">{currentStep.text}</span>
    {/if}
  </p>

  <!-- Always there too; without a notice it takes no room. -->
  <p
    role="status"
    class={notice === null ? "sr-only" : "max-w-full min-w-0 text-sm font-medium wrap-anywhere"}
    data-testid="change-review-notice"
  >
    {notice ?? ""}
  </p>

  {#if refusal !== null}
    <p
      id={refusalId}
      class="max-w-full min-w-0 text-sm wrap-anywhere"
      data-testid="change-review-refusal"
    >
      {refusal}
    </p>
  {/if}

  <div class="flex flex-wrap items-center gap-1.5">
    <Button
      variant="outline"
      size="sm"
      aria-label={compareLabels.previous}
      disabled={stepCount === 0}
      onclick={onPrevious}
    >
      <ChevronLeftIcon aria-hidden="true" class="size-3.5" />{compareLabels.previousShort}
    </Button>
    <Button
      variant="outline"
      size="sm"
      aria-label={compareLabels.next}
      disabled={stepCount === 0}
      onclick={onNext}
    >
      {compareLabels.nextShort}<ChevronRightIcon aria-hidden="true" class="size-3.5" />
    </Button>
    <Button variant="outline" size="sm" disabled={isApplying} onclick={onClose}>
      {labels.close}
    </Button>
    {#if isApplyOffered}
      <Button
        size="sm"
        disabled={!canApply}
        aria-describedby={refusal === null ? undefined : refusalId}
        onclick={onApply}
      >
        {isApplying ? labels.applying : labels.apply}
      </Button>
    {/if}
  </div>
</header>
