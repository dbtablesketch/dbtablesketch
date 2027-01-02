<script lang="ts">
  // /forgot-password on a server (AC-05.1), signed out or in.
  import { resolve } from "$app/paths";

  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { PasswordResetClient } from "#lib/server-api/password-reset-client.ts";

  import ForgotPasswordPage from "./forgot-password-page.svelte";
  import { ForgotPasswordState } from "./forgot-password-state.svelte.ts";

  const authClient = new AuthClient(messages.accountPages);
  const passwordResetClient = new PasswordResetClient(messages.accountPages);

  const forgotPasswordState = new ForgotPasswordState({
    readPublicInstance: () => authClient.publicInstance(),
    requestLink: (email) => passwordResetClient.requestLink(email),
  });
  void forgotPasswordState.load();
</script>

<ForgotPasswordPage {forgotPasswordState} signInHref={resolve("/login")} />
