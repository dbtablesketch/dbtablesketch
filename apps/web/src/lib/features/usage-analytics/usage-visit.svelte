<script lang="ts">
  // Asks once, and counts the pages and actions of a visitor who agreed (WS-11.2 to WS-11.4). Loaded
  // when the page is idle, and only in the published app (load-usage-analytics.ts).
  import {
    createUsageSender,
    loadContainer,
    siteVersionOf,
    stopUsageAnalytics,
  } from "@dbtablesketch/usage-analytics";
  import { onMount } from "svelte";

  import { page } from "$app/state";

  import { appChannel } from "#lib/app-info.ts";

  import { countAction, startCountingActions } from "./count-action.ts";
  import { pageUsageChoice } from "./page-usage-choice.ts";
  import { publishedGoogleIds } from "./published-google-ids.ts";
  import { countedPageName, isAskedOn } from "./usage-pages.ts";
  import UsageQuestion from "./usage-question.svelte";

  const googleIds = publishedGoogleIds;

  const choice = $derived(pageUsageChoice.current);
  const pageName = $derived(countedPageName(page.route.id));
  /** Another diagram in the same page counts again. This is compared here and never sent. */
  const openedPage = $derived(`${page.route.id} ${page.params.id ?? ""}`);
  /** The question waits for the one about where diagrams are saved (PG-11.4). */
  let isFirstVisitDialogOpen = $state(false);
  let wasAccepted = false;

  const usageSender = createUsageSender({
    page: window,
    choice: () => pageUsageChoice.current,
    referrer: document.referrer,
    siteVersion: siteVersionOf(appChannel),
  });

  $effect(() => {
    if (choice === "accepted") {
      wasAccepted = loadContainer(window, googleIds, choice);
    } else if (wasAccepted) {
      // Taken back, here or in another tab.
      wasAccepted = false;
      stopUsageAnalytics(window, googleIds);
    }
  });

  $effect(() => {
    void openedPage;
    if (choice === "accepted" && pageName !== null) {
      usageSender.countPage(pageName);
    }
  });

  onMount(() => pageUsageChoice.follow());

  // After the effects above, so the page comes before what was done on it.
  onMount(() => startCountingActions(usageSender));

  onMount(() => {
    const countInstallation = () => countAction?.("app installed");
    window.addEventListener("appinstalled", countInstallation);
    return () => window.removeEventListener("appinstalled", countInstallation);
  });

  onMount(() => {
    // A dialog is put at the end of the page's body, so nothing below that has to be watched.
    const lookForDialog = () => {
      isFirstVisitDialogOpen = document.querySelector("[data-first-visit-dialog]") !== null;
    };
    lookForDialog();
    const bodyObserver = new MutationObserver(lookForDialog);
    bodyObserver.observe(document.body, { childList: true });
    return () => bodyObserver.disconnect();
  });
</script>

{#if choice === null && !isFirstVisitDialogOpen && isAskedOn(page.route.id)}
  <UsageQuestion onAnswer={(answer) => pageUsageChoice.give(answer)} />
{/if}
