<script lang="ts">
  // A card that opens one of the tools pages, with the line on it: on /tools (IM-12.4) and on the
  // start page (IM-12.5).
  import { toolCardMessages } from "#lib/i18n/tool-card-messages.ts";

  import type { ToolPageName } from "./tool-pages.ts";

  type Props = {
    pageName: ToolPageName;
    /** The page's resolved address. */
    href: string;
  };

  let { pageName, href }: Props = $props();
</script>

<div class="relative h-full rounded-lg border bg-card p-4 shadow-xs hover:border-blueprint/60">
  <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by the caller -->
  <a
    {href}
    class="font-medium after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
    >{toolCardMessages[pageName].title}</a
  >
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
  <p class="mt-1 text-sm text-muted-foreground">{toolCardMessages[pageName].line}</p>
</div>
