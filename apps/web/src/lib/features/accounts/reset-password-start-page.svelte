<script lang="ts">
  // /reset-password on a server (AC-05.4, AC-05.5), signed out or in: the link says whose password it
  // sets, not the session. The token leaves the address at once and goes to the server in a request's
  // body only.
  import { afterNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { messages } from "#lib/i18n/en.ts";
  import { PasswordResetClient } from "#lib/server-api/password-reset-client.ts";

  import ResetPasswordPage from "./reset-password-page.svelte";
  import { ResetPasswordState } from "./reset-password-state.svelte.ts";

  const passwordResetClient = new PasswordResetClient(messages.accountPages);

  const resetPasswordState = new ResetPasswordState({
    setNewPassword: (details) => passwordResetClient.setNewPassword(details),
    onPasswordSet: () => {
      void goto(resolve("/login"), { replaceState: true, state: { isPasswordChanged: true } });
    },
  });

  function openLink() {
    const token = window.location.hash.replace(/^#/, "");
    if (token !== "") {
      resetPasswordState.open(token);
      // Not SvelteKit's `replaceState`: that keeps the page's old address, and so the token, in the
      // history entry. This runs `openLink` again, without a token.
      void goto(resolve("/reset-password"), { replaceState: true, reset: false });
    } else if (resetPasswordState.step === "reading") {
      resetPasswordState.open("");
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

<ResetPasswordPage
  {resetPasswordState}
  signInHref={resolve("/login")}
  forgotPasswordHref={resolve("/forgot-password")}
/>
