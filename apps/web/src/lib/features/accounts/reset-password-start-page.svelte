<script lang="ts">
  // /reset-password on a server (AC-05.4, AC-05.5), signed out or in: the link says whose password it
  // sets, not the session. The token leaves the address at once and goes to the server in a request's
  // body only.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { messages } from "#lib/i18n/en.ts";
  import { PasswordResetClient } from "#lib/server-api/password-reset-client.ts";

  import LinkReader from "./link-reader.svelte";
  import ResetPasswordPage from "./reset-password-page.svelte";
  import { ResetPasswordState } from "./reset-password-state.svelte.ts";

  const passwordResetClient = new PasswordResetClient(messages.accountPages);

  const resetPasswordState = new ResetPasswordState({
    setNewPassword: (details) => passwordResetClient.setNewPassword(details),
    onPasswordSet: () => {
      void goto(resolve("/login"), { replaceState: true, state: { isPasswordChanged: true } });
    },
  });
</script>

<LinkReader page="/reset-password" onOpen={(token) => resetPasswordState.open(token)} />

<ResetPasswordPage
  {resetPasswordState}
  signInHref={resolve("/login")}
  forgotPasswordHref={resolve("/forgot-password")}
/>
