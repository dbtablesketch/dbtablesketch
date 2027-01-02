<script lang="ts">
  // The guided tour (NV-10), in both builds: what is below this layout finds a storage in the page's memory
  // where the rest of the app finds the browser's or the server's.
  import type { Snippet } from "svelte";

  import { createMemoryAppStorage } from "#lib/features/guided-tour/memory-storage.ts";
  import { createTourPlace } from "#lib/features/guided-tour/tour-place.ts";
  import { provideAppStorage, provideDiagramPlace } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  provideAppStorage(createMemoryAppStorage());
  provideDiagramPlace(createTourPlace());
</script>

{@render children()}
