<script lang="ts">
  // The password reset in the design preview (AC-05): the app's own pages and states on sample
  // answers. Nothing is asked of a server and no mail is sent.
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import ForgotPasswordPage from "#lib/features/accounts/forgot-password-page.svelte";
  import { ForgotPasswordState } from "#lib/features/accounts/forgot-password-state.svelte.ts";
  import ResetPasswordPage from "#lib/features/accounts/reset-password-page.svelte";
  import { ResetPasswordState } from "#lib/features/accounts/reset-password-state.svelte.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const isAskingForLink = openedView.startsWith("ask") || openedView === "email-off";
  const forgotPasswordHref = resolve("/design-preview/password-reset/[[state]]", { state: "ask" });

  /** What the server answers in the states that show a refusal. */
  const refusals: Record<string, ConstructorParameters<typeof AuthRequestError>[0]> = {
    "ask-refused": {
      code: "invalid_fields",
      message: "Some fields are not valid.",
      status: 422,
      fields: {
        email: { code: "email_invalid", message: "Enter an email address like name@example.com." },
      },
    },
    "ask-too-often": {
      code: "too_many_password_resets",
      message: "Too many password resets. Try again later.",
      status: 429,
      retryAfterSeconds: 600,
    },
    "new-password-refused": {
      code: "invalid_fields",
      message: "Some fields are not valid.",
      status: 422,
      fields: {
        password: { code: "password_length", message: "Use 12 to 128 characters." },
      },
    },
    "link-not-working": { code: "reset_link_not_found", message: "", status: 404 },
  };

  async function answer() {
    const refusal = refusals[openedView];
    if (refusal !== undefined) {
      throw new AuthRequestError(refusal);
    }
  }

  const forgotPasswordState = new ForgotPasswordState({
    readPublicInstance: async () => ({ isEmailOn: openedView !== "email-off" }),
    requestLink: answer,
  });
  const resetPasswordState = new ResetPasswordState({
    setNewPassword: answer,
    onPasswordSet: () => void goto(forgotPasswordHref),
  });
  void openView();

  async function openView() {
    if (!isAskingForLink) {
      resetPasswordState.open(openedView === "link-missing" ? "" : "preview");
      if (openedView in refusals) {
        await resetPasswordState.submit();
      }
      return;
    }
    await forgotPasswordState.load();
    if (openedView !== "ask" && openedView !== "email-off") {
      forgotPasswordState.email = openedView === "ask-refused" ? "ada" : "ada@example.com";
      await forgotPasswordState.submit();
    }
  }
</script>

{#if isAskingForLink}
  <ForgotPasswordPage {forgotPasswordState} signInHref={forgotPasswordHref} />
{:else}
  <ResetPasswordPage {resetPasswordState} signInHref={forgotPasswordHref} {forgotPasswordHref} />
{/if}
