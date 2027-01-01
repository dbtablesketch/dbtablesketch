<script lang="ts">
  import "../app.css";

  import { onMount, type Component, type Snippet } from "svelte";

  import { page } from "$app/state";

  import { Toaster } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  import { prefetchAppCodeWhenIdle } from "#lib/app-prefetch.ts";
  import { isServerMode } from "#lib/app-info.ts";
  import { provideOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { providePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { loadUsageVisitWhenIdle } from "#lib/features/usage-analytics/load-usage-analytics.ts";
  import { createDiagramPlace } from "#lib/storage/diagram-place.ts";
  import {
    createBrowserAppStorage,
    createServerAppStorage,
    provideAppStorage,
    provideDiagramPlace,
  } from "#lib/storage/storage-context.ts";
  import { storageName } from "#lib/storage/storage-names.ts";

  let { children }: { children: Snippet } = $props();

  // Static mode keeps diagrams in this browser (D10); server mode on the server (SV-06.9).
  provideAppStorage(isServerMode ? createServerAppStorage() : createBrowserAppStorage());
  provideDiagramPlace(createDiagramPlace(isServerMode ? "server" : "browser"));
  provideOpenedFileHandOff();
  providePendingImportHandOff();
  // An embed (SH-03) loads nothing ahead and asks for no link in somebody else's page.
  const isEmbed = isServerMode && page.route.id?.startsWith("/embed/") === true;
  /** Asks whether visits may be counted and counts them (WS-11), in the published app alone. */
  let UsageVisit = $state.raw<Component | null>(null);
  onMount(() => {
    if (isEmbed) {
      return;
    }
    // Loads the code the app fetches on demand once the first page is idle (PG-10.2).
    prefetchAppCodeWhenIdle();
    void loadUsageVisitWhenIdle?.().then((loaded) => (UsageVisit = loaded?.default ?? null));
    // Server mode asks the server for its source link once (SV-09.3); the static build keeps its own.
    if (isServerMode) {
      void sourceLink.askServer();
    }
  });
</script>

<!-- The names mode-watcher has by itself, but for the beta beside a stable app (WS-04.2). -->
<ModeWatcher
  modeStorageKey={storageName("mode-watcher-mode")}
  themeStorageKey={storageName("mode-watcher-theme")}
/>
<Toaster position="bottom-center" />
{@render children()}
{#if UsageVisit}
  <UsageVisit />
{/if}
