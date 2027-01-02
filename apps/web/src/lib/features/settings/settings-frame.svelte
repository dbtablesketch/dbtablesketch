<script lang="ts">
  // What every settings page has around it: the top bar back to the diagrams, the Settings heading
  // and the navigation beside the section. The settings layout and the design preview both show it.
  import type { Snippet } from "svelte";

  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";

  import AppLogo from "#lib/components/app-logo.svelte";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    /** The navigation's links; null while nobody knows who is signed in, for no navigation. */
    sections: { href: string; label: string; isCurrent: boolean }[] | null;
    /** The bar's last one, in the corner. */
    cornerButton?: Snippet;
    children: Snippet;
  };

  let { sections, cornerButton, children }: Props = $props();

  const labels = messages.settingsPages;
</script>

<div class="flex min-h-dvh flex-col">
  <header class="flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-6">
    <a
      href={resolve("/")}
      class="flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <AppLogo />
      <span class="font-semibold tracking-tight max-sm:sr-only">{messages.appName}</span>
    </a>
    <div class="ml-auto flex items-center gap-2">
      <a
        href={resolve("/")}
        class="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >{labels.backToDiagrams}</a
      >
      <ThemeToggle label={messages.toggleTheme} />
      {@render cornerButton?.()}
    </div>
  </header>

  <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
    <h1 class="text-2xl font-semibold tracking-tight">{labels.title}</h1>

    {#if sections}
      <div class="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
        <nav aria-label={labels.navigationLabel} class="sm:w-48 sm:shrink-0">
          <ul class="flex flex-wrap gap-1 sm:flex-col">
            <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives them -->
            {#each sections as section (section.href)}
              <li>
                <a
                  href={section.href}
                  aria-current={section.isCurrent ? "page" : undefined}
                  class="block rounded-md px-3 py-1.5 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                  >{section.label}</a
                >
              </li>
            {/each}
            <!-- eslint-enable svelte/no-navigation-without-resolve -->
          </ul>
        </nav>
        <div class="min-w-0 flex-1">
          {@render children()}
        </div>
      </div>
    {:else}
      {@render children()}
    {/if}
  </main>
</div>
