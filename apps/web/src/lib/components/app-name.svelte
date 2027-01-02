<script lang="ts">
  // The logo and the name in the bar of a page outside the editor. In the Browser edition they lead
  // to the website the app is a part of; a server has no website of its own, so there they are text.
  import { isServerMode, siteAddress } from "#lib/app-info.ts";
  import { messages } from "#lib/i18n/en.ts";

  import AppLogo from "./app-logo.svelte";
</script>

{#snippet logoAndName()}
  <AppLogo />
  <span class="font-semibold tracking-tight">{messages.appName}</span>
{/snippet}

{#if isServerMode}
  {@render logoAndName()}
{:else}
  <!-- eslint-disable svelte/no-navigation-without-resolve -- the website, outside the app -->
  <a
    href={siteAddress}
    rel="external"
    class="-m-1 flex items-center gap-3 rounded-md p-1 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    title={messages.toWebsite}
  >
    {@render logoAndName()}
  </a>
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
{/if}
