<script lang="ts">
  // An audit log (SV-12.7), the instance's or a team's: what happened, the newest first, 50 events at a
  // time, with filters that stand in the page's address and the export (SV-12.8). The app and the design
  // preview both show it.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick, untrack } from "svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { auditMessages as labels } from "#lib/i18n/audit-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { describeEventTime, describeExactEventTime } from "./audit-event-time.ts";
  import AuditFilterFields from "./audit-filter-fields.svelte";
  import {
    addressSearchOf,
    auditFiltersInAddress,
    hasAuditFilters,
    type AuditFilters,
  } from "./audit-filters.ts";
  import type { AuditLogState } from "./audit-log-state.svelte.ts";
  import { deletedIdOf, describeAuditEvent } from "./describe-audit-event.ts";

  type Props = {
    auditState: AuditLogState;
    /** The page of the team whose log it is; not there for the instance's. */
    teamHref?: string;
  };

  let { auditState, teamHref }: Props = $props();

  const view = $derived(auditState.view);
  const isTeamLog = $derived(auditState.logKind === "team");
  const isReadable = $derived(view.kind === "ready" || view.kind === "failed");

  const openedPath = page.url.pathname;

  // The address says what is filtered, also after a reload.
  $effect(() => {
    if (page.url.pathname !== openedPath) {
      return;
    }
    const filters = auditFiltersInAddress(page.url.searchParams, auditState.logKind);
    untrack(() => void auditState.showFilters(filters));
  });

  function changeFilters(filters: AuditFilters) {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the page's own address
    void goto(`${openedPath}${addressSearchOf(filters)}`, {
      replaceState: true,
      reset: false,
    });
  }

  async function loadAgain() {
    await auditState.load();
    await tick();
    // The button went with the failure.
    if (document.activeElement === document.body) {
      document.getElementById("audit-heading")?.focus();
    }
  }

  async function showMore() {
    const shownCount = view.kind === "ready" ? view.events.length : 0;
    const addedCount = await auditState.showMore();
    await tick();
    // The button goes with the last page: the focus then moves on to the first event that came.
    if (addedCount > 0 && document.activeElement === document.body) {
      document.getElementById(`audit-event-${shownCount}`)?.focus({ preventScroll: true });
    }
  }
</script>

<div class="grid gap-6" data-testid="audit-log">
  {#if teamHref !== undefined}
    <div>
      <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
      <a
        href={teamHref}
        class="inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ArrowLeftIcon aria-hidden="true" class="size-4 shrink-0" />
        <span class="wrap-anywhere">{auditState.teamName ?? messages.teamSettings.teams}</span>
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </div>
  {/if}

  {#if view.kind === "loading"}
    <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {:else if view.kind === "not-found"}
    <p class="text-sm">{messages.teamSettings.notFound}</p>
  {:else if view.kind === "refused"}
    <p class="text-sm">{view.reason}</p>
  {/if}

  {#if isReadable}
    <section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="audit-heading">
      <h2
        id="audit-heading"
        tabindex="-1"
        class="text-lg font-semibold tracking-tight outline-none"
      >
        {labels.heading}
      </h2>
      <p class="mt-1 text-sm text-muted-foreground">
        {isTeamLog ? labels.teamDescription : labels.instanceDescription}
      </p>

      <div class="mt-6">
        <AuditFilterFields {auditState} onChange={changeFilters} />
      </div>

      {#if view.kind === "failed"}
        <div class="mt-6 grid gap-3">
          <FormProblem lines={[labels.failed, view.reason]} />
          <div>
            <Button
              variant="outline"
              aria-busy={auditState.isReading}
              onclick={() => void loadAgain()}>{labels.tryAgain}</Button
            >
          </div>
        </div>
      {:else if view.kind === "ready"}
        {@const { events } = view}
        <div class="mt-6 flex flex-wrap items-center gap-2">
          {#each ["csv", "json"] as const as format (format)}
            <Button variant="outline" size="sm" href={auditState.exportAddress(format)} download>
              <DownloadIcon aria-hidden="true" />{labels.exportAs[format]}
            </Button>
          {/each}
        </div>

        {#if events.length > 0}
          <ol
            class={[
              "mt-4 divide-y rounded-md border text-sm transition-opacity",
              auditState.isReading && "opacity-60",
            ]}
            aria-label={labels.events}
            aria-busy={auditState.isReading}
          >
            {#each events as event, position (event.id)}
              {@const deletedId = deletedIdOf(event)}
              <li
                id={`audit-event-${position}`}
                tabindex="-1"
                class="grid gap-x-4 gap-y-0.5 px-3 py-2.5 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none sm:grid-cols-[10.5rem_minmax(0,1fr)]"
                data-audit-kind={event.kind}
              >
                <time
                  datetime={event.at}
                  title={describeExactEventTime(event.at)}
                  class="text-xs leading-5 text-foreground/80">{describeEventTime(event.at)}</time
                >
                <div class="min-w-0">
                  <p class="wrap-anywhere">{describeAuditEvent(event)}</p>
                  {#if deletedId !== null}
                    <p class="text-xs wrap-anywhere text-foreground/80">{labels.idOf(deletedId)}</p>
                  {/if}
                  {#if event.clientAddress !== null}
                    <p class="text-xs wrap-anywhere text-foreground/80">
                      {labels.from(event.clientAddress)}
                    </p>
                  {/if}
                </div>
              </li>
            {/each}
          </ol>
        {/if}

        {#if auditState.moreProblem !== null}
          <div class="mt-4">
            <FormProblem lines={[labels.moreFailed, auditState.moreProblem]} />
          </div>
        {/if}
        <div class="mt-4 flex flex-wrap items-center gap-3">
          {#if view.nextCursor !== null}
            <Button
              variant="outline"
              aria-busy={auditState.isReadingMore}
              onclick={() => void showMore()}
            >
              {#if auditState.isReadingMore}
                <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.showingMore}
              {:else}
                {labels.showMore}
              {/if}
            </Button>
          {/if}
          <p class="text-sm text-muted-foreground" role="status" data-testid="audit-count">
            {#if auditState.isReading}
              {labels.loading}
            {:else if events.length === 0}
              {hasAuditFilters(auditState.filters) ? labels.noMatches : labels.noEvents}
            {:else}
              {view.nextCursor === null
                ? labels.allShown(events.length)
                : labels.shownCount(events.length)}
            {/if}
          </p>
        </div>
      {/if}
    </section>
  {/if}
</div>
