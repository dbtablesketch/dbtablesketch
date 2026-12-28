<script lang="ts">
  // The Single sign-on section of /settings/instance (TM-08.1, TM-08.8): the address to register at the
  // provider, the provider, who can sign in there, and whether passwords still work. The client secret is
  // never filled in, and what the environment sets can be read but not changed. The design preview shows
  // the same section on sample settings.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import NumberSettingField from "#lib/features/settings/number-setting-field.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import type { SingleSignOnSettingsState } from "#lib/features/settings/single-sign-on-settings-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { singleSignOnMessages as labels } from "#lib/i18n/single-sign-on-messages.ts";
  import {
    singleSignOnFieldWireKeys,
    type SingleSignOnField,
  } from "#lib/server-api/single-sign-on-client.ts";

  let { singleSignOnState }: { singleSignOnState: SingleSignOnSettingsState } = $props();

  type TextField = Exclude<
    SingleSignOnField,
    "createsAccounts" | "sessionHours" | "isPasswordSignInOn"
  >;

  let formElement = $state<HTMLFormElement | null>(null);
  let headingElement = $state<HTMLElement | null>(null);
  let saveButton = $state<HTMLElement | null>(null);
  let redirectAddressInput = $state<HTMLInputElement | null>(null);
  let copyResult = $state("");

  const saved = $derived(singleSignOnState.saved);
  const problem = $derived(saved?.problem ?? null);
  const isBusy = $derived(singleSignOnState.isSaving);
  const clientSecretHint = $derived.by(() => {
    if (singleSignOnState.isClientSecretNeededAgain) {
      return labels.clientSecretAgain;
    }
    return saved?.isClientSecretSet ? labels.clientSecretSaved : labels.clientSecretHint;
  });
  /** On, it can only be turned off with a saved provider; off, it can always be turned on. */
  const isPasswordSwitchBlocked = $derived(
    singleSignOnState.form.isPasswordSignInOn && singleSignOnState.passwordsOffObstacle !== null,
  );

  function hintOf(field: SingleSignOnField, hint: string): string {
    return singleSignOnState.isSetByEnvironment(field) ? labels.setByEnvironment : hint;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await singleSignOnState.save();
    await tick();
    if (!singleSignOnState.isAskingAboutPasswords) {
      focusRefusedField();
    }
  }

  function focusRefusedField(): boolean {
    const refusedField = formElement?.querySelector<HTMLElement>("[aria-invalid='true']");
    refusedField?.focus();
    return refusedField !== null && refusedField !== undefined;
  }

  /** After the question: the refused field, Save when there is still something to save, or the heading. */
  function focusAfterQuestion() {
    if (!focusRefusedField()) {
      (singleSignOnState.hasChanges ? saveButton : headingElement)?.focus();
    }
  }

  async function copyRedirectAddress(redirectAddress: string) {
    // Emptied first, so a second copy is announced too.
    copyResult = "";
    try {
      await navigator.clipboard.writeText(redirectAddress);
      copyResult = labels.redirectAddressCopied;
    } catch {
      // Refused, as on a server without HTTPS.
      copyResult = labels.redirectAddressNotCopied;
      redirectAddressInput?.focus();
      redirectAddressInput?.select();
    }
  }
</script>

{#snippet textField(field: TextField, label: string, hint: string)}
  <div oninput={() => singleSignOnState.edited()}>
    <AccountFormField
      id={`single-sign-on-${singleSignOnFieldWireKeys[field].replaceAll("_", "-")}`}
      type={field === "clientSecret" ? "password" : "text"}
      autocomplete={field === "clientSecret" ? "new-password" : "off"}
      {label}
      hint={hintOf(field, hint)}
      error={singleSignOnState.fieldErrors[field]}
      isReadOnly={singleSignOnState.isSetByEnvironment(field)}
      isDisabled={isBusy}
      bind:value={singleSignOnState.form[field]}
    />
  </div>
{/snippet}

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="single-sign-on-heading"
>
  <h2
    id="single-sign-on-heading"
    tabindex="-1"
    class="text-lg font-semibold tracking-tight outline-none"
    bind:this={headingElement}
  >
    {labels.heading}
  </h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

  {#if singleSignOnState.loadState === "ready" && saved !== null}
    <form class="mt-6 grid gap-6" bind:this={formElement} onsubmit={save} novalidate>
      {#if singleSignOnState.formProblem}
        <FormProblem lines={[singleSignOnState.formProblem]} />
      {:else if problem !== null}
        <FormProblem lines={[labels.problems[problem] ?? labels.otherProblem]} />
      {/if}

      {#if saved.redirectAddress === null}
        <p class="text-sm">{labels.publicUrlMissing}</p>
      {:else}
        {@const { redirectAddress } = saved}
        <div class="grid gap-1.5">
          <Label for="single-sign-on-redirect-address">{labels.redirectAddressLabel}</Label>
          <div class="flex flex-wrap gap-2">
            <Input
              id="single-sign-on-redirect-address"
              class="min-w-0 flex-1 basis-48 font-mono text-xs"
              value={redirectAddress}
              readonly
              bind:ref={redirectAddressInput}
              onfocus={() => redirectAddressInput?.select()}
              aria-describedby="single-sign-on-redirect-address-hint"
            />
            <Button variant="outline" onclick={() => void copyRedirectAddress(redirectAddress)}
              >{labels.copyRedirectAddress}</Button
            >
          </div>
          <p id="single-sign-on-redirect-address-hint" class="text-xs text-muted-foreground">
            {labels.redirectAddressHint}
          </p>
          <p
            class={copyResult === "" ? "sr-only" : "text-sm text-muted-foreground"}
            role="status"
            data-testid="redirect-address-copied"
          >
            {copyResult}
          </p>
        </div>
      {/if}

      {@render textField("issuer", labels.issuerLabel, labels.issuerHint)}
      <div class="grid gap-4 sm:grid-cols-2">
        {@render textField("clientId", labels.clientIdLabel, labels.clientIdHint)}
        {@render textField("clientSecret", labels.clientSecretLabel, clientSecretHint)}
      </div>
      {@render textField("buttonName", labels.buttonNameLabel, labels.buttonNameHint)}

      <fieldset class="grid grid-cols-[minmax(0,1fr)] gap-6 border-t pt-6">
        <legend class="sr-only">{labels.joining}</legend>
        <SettingSwitch
          id="single-sign-on-creates-accounts"
          settingKey={singleSignOnFieldWireKeys.createsAccounts}
          label={labels.createsAccountsLabel}
          hint={hintOf("createsAccounts", labels.createsAccountsHint)}
          error={singleSignOnState.fieldErrors.createsAccounts}
          bind:isOn={singleSignOnState.form.createsAccounts}
          onChange={() => singleSignOnState.edited()}
          isDisabled={isBusy || singleSignOnState.isSetByEnvironment("createsAccounts")}
        />
        <div class="grid gap-4 sm:grid-cols-2">
          {@render textField("requiredClaim", labels.requiredClaimLabel, labels.requiredClaimHint)}
          {@render textField(
            "requiredClaimValue",
            labels.requiredClaimValueLabel,
            labels.requiredClaimValueHint,
          )}
        </div>
        {@render textField("groupsClaim", labels.groupsClaimLabel, labels.groupsClaimHint)}
        <NumberSettingField
          id="single-sign-on-session-hours"
          settingKey={singleSignOnFieldWireKeys.sessionHours}
          label={labels.sessionHoursLabel}
          hint={hintOf("sessionHours", labels.sessionHoursHint)}
          error={singleSignOnState.fieldErrors.sessionHours}
          bind:text={singleSignOnState.form.sessionHours}
          onChange={() => singleSignOnState.edited()}
          isDisabled={isBusy || singleSignOnState.isSetByEnvironment("sessionHours")}
        />
        <SettingSwitch
          id="single-sign-on-password-sign-in"
          settingKey={singleSignOnFieldWireKeys.isPasswordSignInOn}
          label={labels.passwordSignInLabel}
          hint={hintOf(
            "isPasswordSignInOn",
            isPasswordSwitchBlocked && singleSignOnState.passwordsOffObstacle !== null
              ? singleSignOnState.passwordsOffObstacle
              : labels.passwordSignInHint,
          )}
          error={singleSignOnState.fieldErrors.isPasswordSignInOn}
          bind:isOn={singleSignOnState.form.isPasswordSignInOn}
          onChange={() => singleSignOnState.edited()}
          isDisabled={isBusy ||
            singleSignOnState.isSetByEnvironment("isPasswordSignInOn") ||
            isPasswordSwitchBlocked}
        />
      </fieldset>

      <div
        class={singleSignOnState.warnings.length === 0 ? "sr-only" : "grid gap-2"}
        role="status"
        data-testid="single-sign-on-warnings"
      >
        {#each singleSignOnState.warnings as warning (warning)}
          <p class="rounded-md border px-3 py-2 text-sm">{warning}</p>
        {/each}
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          bind:ref={saveButton}
          disabled={isBusy || !singleSignOnState.hasChanges}
          aria-busy={isBusy}
        >
          {#if isBusy}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
          {:else}
            {labels.save}
          {/if}
        </Button>
        <p class="text-sm text-muted-foreground" role="status" data-testid="single-sign-on-saved">
          {singleSignOnState.isSavedNoticeShown ? labels.saved : ""}
        </p>
      </div>
    </form>
  {:else if singleSignOnState.loadState === "failed"}
    <div class="mt-6 grid gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void singleSignOnState.load()}
          >{messages.settingsPages.tryAgain}</Button
        >
      </div>
    </div>
  {:else}
    <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{messages.settingsPages
        .loading}
    </p>
  {/if}
</section>

<!-- Bound by functions, so the question stays open while its save runs. -->
<Dialog.Root
  bind:open={
    () => singleSignOnState.isAskingAboutPasswords,
    (isOpen) => {
      if (!isOpen) {
        singleSignOnState.closeQuestion();
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      focusAfterQuestion();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{labels.passwordsOffTitle}</Dialog.Title>
      <Dialog.Description class="grid gap-2 text-sm text-muted-foreground">
        <span class="wrap-anywhere"
          >{labels.peopleNotConnected(
            saved?.peopleNotConnected ?? 0,
            singleSignOnState.providerName,
          )}</span
        >
        <span>{labels.adminsKeepPasswords}</span>
        <span>{labels.sessionsStay}</span>
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" disabled={isBusy} onclick={() => singleSignOnState.closeQuestion()}
        >{messages.settingsPages.cancel}</Button
      >
      <Button
        variant="destructive"
        disabled={isBusy}
        aria-busy={isBusy}
        onclick={() => void singleSignOnState.confirmPasswordsOff()}
        >{labels.turnPasswordsOff}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
