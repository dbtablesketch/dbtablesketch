<script lang="ts">
  // The page a reset link opens (AC-05.4, AC-05.5), in the app and in the design preview.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { passwordResetMessages as labels } from "#lib/i18n/password-reset-messages.ts";

  import AccountFormField from "./account-form-field.svelte";
  import AccountPageFrame from "./account-page-frame.svelte";
  import AccountPageLink from "./account-page-link.svelte";
  import AccountPageOutcome from "./account-page-outcome.svelte";
  import FormProblem from "./form-problem.svelte";
  import type { ResetPasswordState } from "./reset-password-state.svelte.ts";

  type Props = {
    resetPasswordState: ResetPasswordState;
    signInHref: string;
    forgotPasswordHref: string;
  };

  let { resetPasswordState, signInHref, forgotPasswordHref }: Props = $props();

  let passwordInput = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (resetPasswordState.step === "form") {
      passwordInput?.focus();
    }
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    await resetPasswordState.submit();
    // The field was disabled meanwhile, which took the focus from it.
    await tick();
    passwordInput?.focus();
  }
</script>

<AccountPageFrame
  title={labels.newPasswordTitle}
  description={resetPasswordState.step === "form" ? labels.newPasswordDescription : ""}
>
  <div class="grid gap-4">
    {#if resetPasswordState.step === "form"}
      <form class="grid gap-4" onsubmit={submit} novalidate>
        {#if resetPasswordState.formProblem}
          <FormProblem lines={resetPasswordState.formProblem} />
        {/if}
        <AccountFormField
          id="password"
          type="password"
          label={labels.newPasswordLabel}
          autocomplete="new-password"
          hint={messages.accountPages.newPasswordHint}
          bind:value={resetPasswordState.password}
          bind:input={passwordInput}
          error={resetPasswordState.passwordError}
          isDisabled={resetPasswordState.isSubmitting}
        />
        <Button
          type="submit"
          class="mt-2 w-full"
          disabled={resetPasswordState.isSubmitting}
          aria-busy={resetPasswordState.isSubmitting}
        >
          {#if resetPasswordState.isSubmitting}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.settingPassword}
          {:else}
            {labels.setPassword}
          {/if}
        </Button>
      </form>
    {:else if resetPasswordState.step !== "reading"}
      <AccountPageOutcome
        text={resetPasswordState.step === "link-missing"
          ? labels.linkMissing
          : labels.linkNotWorking}
      />
      <AccountPageLink href={forgotPasswordHref} label={labels.askForNewLink} />
    {/if}
    <AccountPageLink href={signInHref} label={messages.accountPages.backToSignIn} />
  </div>
</AccountPageFrame>
