<script lang="ts">
  // Reads the token of the link that opened the page (TM-01.3, AC-05.5, AC-06.1, AC-06.6) and takes it
  // out of the address and the history entry before anything is asked of the server. It shows nothing.
  import { afterNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  type Props = {
    page: "/invite" | "/reset-password" | "/confirm-email" | "/unsubscribe";
    /** Called with the token of each link, and once with an empty one when the page has none. */
    onOpen: (token: string) => void;
  };

  let { page, onOpen }: Props = $props();

  let isOpened = false;

  function openLink() {
    const token = window.location.hash.replace(/^#/, "");
    if (token !== "") {
      isOpened = true;
      onOpen(token);
      // Not SvelteKit's `replaceState`: that keeps the page's old address, and so the token, in the
      // history entry. This runs `openLink` again, without a token.
      void goto(resolve(page), { replaceState: true, reset: false });
    } else if (!isOpened) {
      isOpened = true;
      onOpen("");
    }
  }

  afterNavigate(openLink);

  /** Another link pasted into the address of the open page changes only what follows the `#`. */
  function openPastedLink() {
    if (window.location.hash !== "") {
      openLink();
    }
  }
</script>

<svelte:window onhashchange={openPastedLink} />
