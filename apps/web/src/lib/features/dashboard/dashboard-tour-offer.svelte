<script lang="ts">
  // The guided tour's card on the dashboard (NV-10.1), for an account that can open no diagram at all. The
  // other places are asked for theirs only while the card is unanswered and the place shown is empty, so
  // everybody else's dashboard keeps its one list request (DM-01.1).
  import TourOfferCard from "#lib/features/guided-tour/tour-offer-card.svelte";
  import { TourOffer } from "#lib/features/guided-tour/tour-offer.svelte.ts";
  import type { AccountPlace } from "#lib/storage/account-place.ts";

  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import { hasAnyDiagramElsewhere } from "./has-any-diagram.ts";

  type Props = {
    accountId: string;
    /** Null until they are read. */
    teams: readonly { readonly id: string }[] | null;
    listDashboard: (place: AccountPlace) => Promise<readonly unknown[]>;
  };

  let { accountId, teams, listDashboard }: Props = $props();

  const dashboard = useDashboardState();
  // The page is left when somebody else signs in.
  // svelte-ignore state_referenced_locally
  const offer = new TourOffer(accountId);
  /** Null until the other places were asked. */
  let hasDiagramsElsewhere = $state<boolean | null>(null);
  let hasAsked = false;

  $effect(() => {
    const isPlaceEmpty =
      dashboard.status === "ready" && !dashboard.isLoading && dashboard.diagrams.length === 0;
    if (hasAsked || offer.isAnswered || !isPlaceEmpty || teams === null) {
      return;
    }
    hasAsked = true;
    void askElsewhere(dashboard.place, teams);
  });

  async function askElsewhere(
    emptyPlace: AccountPlace,
    knownTeams: readonly { readonly id: string }[],
  ) {
    // Without an answer there is no card on this visit: it may be somebody who has diagrams.
    hasDiagramsElsewhere = await hasAnyDiagramElsewhere({
      emptyPlace,
      teams: knownTeams,
      listDashboard,
    }).catch(() => null);
  }
</script>

<TourOfferCard {offer} hasDiagrams={dashboard.diagrams.length > 0 ? true : hasDiagramsElsewhere} />
