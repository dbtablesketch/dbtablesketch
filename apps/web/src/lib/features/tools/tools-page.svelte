<script lang="ts">
  // /tools (IM-12.4): the tools pages with a line on each. The design preview shows the same list
  // with links to its own pages.
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";

  import ToolCard from "./tool-card.svelte";
  import { toolPageNames, type ToolPageName } from "./tool-pages.ts";
  import ToolsPageFrame from "./tools-page-frame.svelte";

  type Props = {
    /** The resolved address of a page. */
    hrefOf: (pageName: ToolPageName) => string;
    /** The resolved address of the diagram list. */
    diagramsHref: string;
  };

  let { hrefOf, diagramsHref }: Props = $props();
</script>

<ToolsPageFrame
  title={toolsMessages.title}
  line={toolsMessages.description}
  metaDescription={toolsMessages.metaDescription}
  back={{ href: diagramsHref, label: messages.yourDiagrams }}
>
  <ul class="mt-8 grid gap-4 sm:grid-cols-2" aria-label={toolsMessages.title}>
    {#each toolPageNames as name (name)}
      <li><ToolCard pageName={name} href={hrefOf(name)} /></li>
    {/each}
  </ul>
</ToolsPageFrame>
