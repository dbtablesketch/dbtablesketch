<script lang="ts">
  // "Continue with <name>" (TM-08.2). A long name of the provider wraps in place of widening the page.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  import { Button, type ButtonVariant } from "@dbtablesketch/ui/components/ui/button/index.js";

  type Props = {
    label: string;
    variant?: ButtonVariant;
    /** An address to open as a page, or what a press does. */
    href?: string;
    onclick?: () => void;
    isDisabled?: boolean;
    /** Whether the way to the provider is being asked for. */
    isBusy?: boolean;
  };

  let {
    label,
    variant = "default",
    href,
    onclick,
    isDisabled = false,
    isBusy = false,
  }: Props = $props();
</script>

<!-- The address is the server's, not one of the app's pages, so the router leaves it alone. -->
<Button
  {variant}
  class="h-auto min-h-8 w-full py-1.5 text-center wrap-anywhere whitespace-normal"
  {href}
  {onclick}
  disabled={isDisabled}
  aria-busy={isBusy}
  data-sveltekit-reload={href === undefined ? undefined : ""}
>
  {#if isBusy}
    <LoaderCircleIcon aria-hidden="true" class="animate-spin" />
  {/if}
  {label}
</Button>
