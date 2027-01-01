<script lang="ts">
  // The guided tour's card on a start page (NV-10.1), for somebody who has no diagram and has not
  // answered it. It loads nothing of the tour, whose code comes with its page.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import TourCard from "./tour-card.svelte";
  import type { TourOffer } from "./tour-offer.svelte.ts";

  type Props = {
    offer: TourOffer;
    /** Null until it is known, so the card never shows for a moment only. */
    hasDiagrams: boolean | null;
  };

  let { offer, hasDiagrams }: Props = $props();

  $effect(() => {
    if (hasDiagrams) {
      offer.answer();
    }
  });

  function startTour() {
    offer.answer();
    void goto(resolve("/tour"));
  }
</script>

{#if hasDiagrams === false && !offer.isAnswered}
  <div class="mt-6">
    <TourCard onStart={startTour} onDecline={() => offer.answer()} />
  </div>
{/if}
