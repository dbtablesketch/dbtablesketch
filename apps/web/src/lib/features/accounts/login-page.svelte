<script lang="ts">
  // The sign-in page (SV-04.1): email and password, and "Continue with <name>" while people can sign in
  // at a provider (TM-08.2). With passwords off the form is only for the admins, behind a button
  // (TM-08.8). What the provider's way back refused, and where to sign out of the provider too (TM-08.9),
  // stand above. The app at /login and the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { passwordResetMessages } from "#lib/i18n/password-reset-messages.ts";
  import { providerSignInMessages, refusalSentence } from "#lib/i18n/provider-sign-in-messages.ts";
  import type { ProviderSignOut } from "#lib/server-api/account-client.ts";
  import type { PublicInstance, SignInDetails } from "#lib/server-api/auth-client.ts";
  import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";

  import AccountFormField from "./account-form-field.svelte";
  import AccountPageFrame from "./account-page-frame.svelte";
  import AccountPageLink from "./account-page-link.svelte";
  import FormProblem from "./form-problem.svelte";
  import ProviderButton from "./provider-button.svelte";

  type Props = {
    /** What the server lets people do here; null until it says so. */
    publicInstance: Omit<PublicInstance, "sourceUrl" | "isApiOpen"> | null;
    /** Whether to link to /draw. */
    isPlaygroundOpen: boolean;
    /** The page asked for, which the linked pages keep. */
    next: string | null;
    /** Where "Continue with <name>" leads. */
    providerHref: string;
    /** The code the way back from the provider came with. */
    refusalCode: string | null;
    /** Whether /reset-password just led here (AC-05.5). */
    isPasswordChanged: boolean;
    /** Set right after signing out of a session from the provider. */
    providerSignOut: ProviderSignOut | null;
    signIn: (details: SignInDetails) => Promise<unknown>;
    onSignedIn: () => Promise<void> | void;
  };

  let {
    publicInstance,
    isPlaygroundOpen,
    next,
    providerHref,
    refusalCode,
    isPasswordChanged,
    providerSignOut,
    signIn,
    onSignedIn,
  }: Props = $props();

  const labels = messages.accountPages;
  const providerLabels = providerSignInMessages;

  let email = $state("");
  let password = $state("");
  let isSubmitting = $state(false);
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string[] | null>(null);
  /** A new try takes the refusal of the last one away. */
  let isRefusalShown = $state(true);
  let hasChosenAdminForm = $state(false);

  let emailInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);

  const providerName = $derived(publicInstance?.providerName ?? null);
  const isPasswordSignInOn = $derived(publicInstance?.isPasswordSignInOn ?? true);
  // Only an admin's password can have been changed while passwords are off.
  const isFormShown = $derived(isPasswordSignInOn || hasChosenAdminForm || isPasswordChanged);
  const refusal = $derived(
    isRefusalShown
      ? refusalSentence(providerLabels.signInRefusals, refusalCode, providerName)
      : null,
  );

  // The form is there once the server said what the page shows.
  $effect(() => {
    if (publicInstance !== null) {
      untrack(() => emailInput?.focus());
    }
  });

  async function openAdminForm() {
    hasChosenAdminForm = true;
    await tick();
    emailInput?.focus();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    isSubmitting = true;
    fieldErrors = {};
    formProblem = null;
    isRefusalShown = false;
    try {
      await signIn({ email, password });
      await onSignedIn();
    } catch (error) {
      isSubmitting = false;
      await showProblem(error);
    }
  }

  async function showProblem(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      formProblem = [labels.unexpectedAnswer];
      return;
    }
    if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
      await tick();
      (fieldErrors.email ? emailInput : passwordInput)?.focus();
      return;
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      formProblem = [error.message, labels.signInAgainIn(error.retryAfterSeconds)];
    } else {
      formProblem = [error.message];
    }
    if (error.code === "invalid_credentials") {
      password = "";
      await tick();
      passwordInput?.focus();
    }
  }
</script>

<AccountPageFrame title={labels.signInTitle} description={labels.signInDescription}>
  {#if publicInstance !== null}
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
      {#if isPasswordChanged}
        <p class="rounded-md border p-3 text-sm" role="status" data-testid="password-changed">
          {passwordResetMessages.passwordChanged}
        </p>
      {/if}
      {#if providerSignOut !== null}
        <div class="grid gap-3 rounded-md border p-3 text-sm" data-testid="provider-sign-out">
          <p class="wrap-anywhere">
            {providerLabels.signedOutHere(providerSignOut.providerName)}
          </p>
          <ProviderButton
            variant="outline"
            label={providerLabels.signOutThereToo(providerSignOut.providerName)}
            href={providerSignOut.address}
          />
        </div>
      {/if}
      {#if refusal !== null}
        <FormProblem lines={[refusal]} />
      {/if}
      {#if providerName !== null}
        <ProviderButton
          variant={isFormShown ? "outline" : "default"}
          label={providerLabels.continueWith(providerName)}
          href={providerHref}
        />
      {:else if !isPasswordSignInOn}
        <p class="text-sm" data-testid="provider-not-working">
          {providerLabels.providerNotWorking}
        </p>
      {/if}
      {#if !isFormShown}
        <Button variant="ghost" class="w-full" onclick={() => void openAdminForm()}
          >{providerLabels.signInAsAdmin}</Button
        >
      {:else}
        {#if providerName !== null}
          <div class="flex items-center gap-3 text-xs text-muted-foreground">
            <span class="h-px flex-1 bg-border"></span>
            {providerLabels.or}
            <span class="h-px flex-1 bg-border"></span>
          </div>
        {/if}
        <form class="grid gap-4" onsubmit={submit} novalidate>
          {#if !isPasswordSignInOn}
            <p class="text-sm text-muted-foreground">{providerLabels.adminsOnly}</p>
          {/if}
          {#if formProblem}
            <FormProblem lines={formProblem} />
          {/if}
          <AccountFormField
            id="email"
            type="email"
            label={labels.emailLabel}
            autocomplete="email"
            bind:value={email}
            bind:input={emailInput}
            error={fieldErrors.email?.message}
            isDisabled={isSubmitting}
          />
          <AccountFormField
            id="password"
            type="password"
            label={labels.passwordLabel}
            autocomplete="current-password"
            bind:value={password}
            bind:input={passwordInput}
            error={fieldErrors.password?.message}
            isDisabled={isSubmitting}
          />
          <Button
            type="submit"
            class="mt-2 w-full"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {#if isSubmitting}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingIn}
            {:else}
              {labels.signIn}
            {/if}
          </Button>
          {#if publicInstance.isEmailOn}
            <AccountPageLink page="/forgot-password" label={passwordResetMessages.forgotPassword} />
          {/if}
        </form>
      {/if}
      {#if publicInstance.isSignUpOpen}
        <AccountPageLink
          prompt={labels.noAccountYet}
          page="/sign-up"
          label={labels.createAnAccount}
          {next}
        />
      {/if}
      {#if isPlaygroundOpen}
        <AccountPageLink page="/draw" label={labels.tryWithoutAccount} />
      {/if}
    </div>
  {/if}
</AccountPageFrame>
