<script lang="ts">
  // The docs of a diagram on the server, opened on their own: the owner's (DC-01.4), a public
  // diagram's (DC-06.1) and an embed's (DC-06.3). They show each save without a reload.
  import { onMount, untrack, type Snippet } from "svelte";

  import type {
    SharedDiagram,
    SharedDiagramState,
  } from "#lib/features/sharing/shared-diagram.svelte.ts";

  import DocsPage from "./docs-page.svelte";
  import { FollowedDocument, type ReadFollowedDiagram } from "./followed-document.svelte.ts";

  type Props = {
    readDiagram: ReadFollowedDiagram;
    docsAddress: string;
    diagramAddress: string | null;
    inAppDocsAddress?: string;
    /**
     * Lets the page hear of changes as they are made (RT-04.2), from when it shows the diagram.
     * Returns what ends that. Without it the page asks every 30 seconds.
     */
    followLive?: (diagram: SharedDiagram) => () => void;
    /** Shown while there is no document: it opens, is not there, or could not be read. */
    unopened: Snippet<[Exclude<SharedDiagramState, { kind: "shown" }>]>;
  };

  let { readDiagram, docsAddress, diagramAddress, inAppDocsAddress, followLive, unopened }: Props =
    $props();

  const followed = new FollowedDocument((entityTag) => readDiagram(entityTag));
  const opened = $derived(followed.diagram.state);
  /** Stays the same while newer documents take the place of the one shown. */
  const isShown = $derived(opened.kind === "shown");

  onMount(() => {
    followed.open();
    return () => followed.close();
  });

  $effect(() => {
    if (isShown) {
      return untrack(() => followLive?.(followed.diagram));
    }
  });
</script>

{#if opened.kind === "shown"}
  <!-- Read before it is shown, so there is nothing to say while the page describes it. -->
  <DocsPage
    readDocument={async () => followed.document!}
    documentVersion={String(followed.documentVersion)}
    {docsAddress}
    {diagramAddress}
    {inAppDocsAddress}
  >
    {#snippet unopened()}{/snippet}
  </DocsPage>
{:else}
  {@render unopened(opened)}
{/if}
