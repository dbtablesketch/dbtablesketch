<!-- What changes would take away for good, by kind with its names (AI-05.2). It stands above everything
  else the changes do: at the assistant's suggestion, on the card of a finding and in the review. -->
<script lang="ts">
  import { tick } from "svelte";

  import { changeLossMessages as labels } from "#lib/i18n/change-loss-messages.ts";

  import type { Loss } from "./change-effects.ts";

  type Props = {
    /** One at least. */
    losses: readonly Loss[];
    /** Has all names shown; without it the rest is only counted. */
    onShowAll?: () => void;
  };

  let { losses, onShowAll }: Props = $props();

  const titleId = $props.id();
  let box = $state<HTMLElement | null>(null);
  const isCut = $derived(losses.some(({ count, texts }) => texts.length < count));

  /** The button goes away, so the names take the focus. */
  async function showAll() {
    onShowAll?.();
    await tick();
    box?.focus();
  }
</script>

<div
  bind:this={box}
  role="group"
  aria-labelledby={titleId}
  tabindex="-1"
  class="w-full rounded-md border border-destructive/40 bg-destructive/5 px-2 py-1.5 text-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  data-losses
>
  <p id={titleId} class="font-medium">{labels.title}</p>
  <ul class="wrap-anywhere">
    {#each losses as { kind, count, texts } (kind)}
      <li data-lost-kind={kind}>
        <span class="font-medium">{labels.count(kind, count)}</span>:
        <bdi>{texts.join(", ")}</bdi
        >{#if texts.length < count}{` ${labels.more(count - texts.length)}`}{/if}
      </li>
    {/each}
  </ul>
  {#if isCut && onShowAll}
    <button
      type="button"
      class="rounded-sm underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onclick={() => void showAll()}
    >
      {labels.showAll}
    </button>
  {/if}
</div>
