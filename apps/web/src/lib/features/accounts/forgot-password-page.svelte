<script lang="ts">
  // The page that asks for a reset link (AC-05.1), in the app and in the design preview.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { passwordResetMessages as labels } from "#lib/i18n/password-reset-messages.ts";

  import AccountFormField from "./account-form-field.svelte";
  import AccountPageFrame from "./account-page-frame.svelte";
  import AccountPageLink from "./account-page-link.svelte";
  import AccountPageOutcome from "./account-page-outcome.svelte";
  import type { ForgotPasswordState } from "./forgot-password-state.svelte.ts";
  import FormProblem from "./form-problem.svelte";

  type Props = { forgotPasswordState: ForgotPasswordState; signInHref: string };

  let { forgotPasswordState, signInHref }: Props = $props();

  let emailInput = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (forgotPasswordState.step === "form") {
      emailInput?.focus();
    }
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    await forgotPasswordState.submit();
    // The field was disabled meanwhile, which took the focus from it.
    await tick();
    emailInput?.focus();
  }
</script>

<AccountPageFrame
  title={labels.requestTitle}
  description={forgotPasswordState.step === "form" ? labels.requestDescription : ""}
>
  <div class="grid gap-4">
    {#if forgotPasswordState.step === "form"}
      <form class="grid gap-4" onsubmit={submit} novalidate>
        {#if forgotPasswordState.formProblem}
          <FormProblem lines={forgotPasswordState.formProblem} />
        {/if}
        <AccountFormField
          id="email"
          type="email"
          label={messages.accountPages.emailLabel}
          autocomplete="email"
          bind:value={forgotPasswordState.email}
          bind:input={emailInput}
          error={forgotPasswordState.emailError}
          isDisabled={forgotPasswordState.isSubmitting}
        />
        <Button
          type="submit"
          class="mt-2 w-full"
          disabled={forgotPasswordState.isSubmitting}
          aria-busy={forgotPasswordState.isSubmitting}
        >
          {#if forgotPasswordState.isSubmitting}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.sendingLink}
          {:else}
            {labels.sendLink}
          {/if}
        </Button>
      </form>
    {:else if forgotPasswordState.step === "sent"}
      <AccountPageOutcome text={labels.linkSent} />
      <p class="text-sm text-muted-foreground">{labels.nothingArrived}</p>
      <Button variant="outline" class="w-full" onclick={() => forgotPasswordState.askAgain()}>
        {labels.askAgain}
      </Button>
    {:else if forgotPasswordState.step === "off"}
      <AccountPageOutcome text={labels.emailOff} />
    {/if}
    <AccountPageLink href={signInHref} label={messages.accountPages.backToSignIn} />
  </div>
</AccountPageFrame>
