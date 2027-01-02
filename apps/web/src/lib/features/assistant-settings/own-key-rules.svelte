<script lang="ts">
  // Below the admin's Assistant section (AI-13.5): whether people can use their own AI key, and the
  // addresses they can choose. Remove asks first when somebody uses the address, with how many people
  // and never who.
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { providerKinds } from "#lib/server-api/assistant-settings-client.ts";

  import ConfirmDialog from "./confirm-dialog.svelte";
  import { isFocusLost } from "./lost-focus.ts";
  import type { OwnKeyAddress, OwnKeyRulesState } from "./own-key-rules-state.svelte.ts";

  let { rulesState }: { rulesState: OwnKeyRulesState } = $props();

  const labels = assistantSettingsMessages.ownKeys;
  const { kindNames } = assistantSettingsMessages;

  let listHeading = $state<HTMLElement | null>(null);
  let formElement = $state<HTMLFormElement | null>(null);
  let isRemovalAsked = $state(false);
  /** The address whose removal the dialog asks about, kept while it closes. */
  let askedAddress = $state.raw<OwnKeyAddress | null>(null);

  const rules = $derived(rulesState.rules);

  async function add(event: SubmitEvent) {
    event.preventDefault();
    await rulesState.addAddress();
    await tick();
    // The fields were disabled meanwhile, so the focus is on none of them.
    const invalidField = formElement?.querySelector<HTMLElement>("[aria-invalid='true']");
    (invalidField ?? formElement?.querySelector("input"))?.focus();
  }

  async function remove(address: OwnKeyAddress, removeButton: HTMLElement) {
    if (address.peopleCount > 0) {
      askedAddress = address;
      isRemovalAsked = true;
      return;
    }
    const problem = await rulesState.removeAddress(address);
    rulesState.problem = problem;
    if (problem === null) {
      // Its button is gone.
      listHeading?.focus();
      return;
    }
    await tick();
    if (isFocusLost()) {
      removeButton.focus();
    }
  }

  function returnFocus(event: Event) {
    if (!rules?.addresses.some(({ id }) => id === askedAddress?.id)) {
      event.preventDefault();
      listHeading?.focus();
    }
  }
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="own-key-rules-heading"
>
  <h2 id="own-key-rules-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

  {#if rules !== null}
    <div class="mt-6 grid gap-6">
      {#if rulesState.problem !== null}
        <FormProblem lines={[rulesState.problem]} />
      {/if}
      <SettingSwitch
        id="own-keys-allowed"
        settingKey="own_keys_allowed"
        label={labels.allowedLabel}
        hint={rules.isAllowedSetByEnvironment
          ? assistantSettingsMessages.setByEnvironment
          : labels.allowedHint}
        bind:isOn={rulesState.areAllowed}
        onChange={() => void rulesState.saveAllowed()}
        isDisabled={rules.isAllowedSetByEnvironment}
      />

      <div class="grid gap-3 border-t pt-6">
        <h3
          bind:this={listHeading}
          tabindex="-1"
          class="text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {labels.addressesHeading}
        </h3>
        <p class="text-xs text-muted-foreground">
          {rules.areAddressesSetByEnvironment
            ? assistantSettingsMessages.setByEnvironment
            : labels.addressesHint}
        </p>
        {#if rules.addresses.length === 0}
          <p class="text-sm">{labels.noAddresses}</p>
        {:else}
          <ul class="divide-y rounded-md border" data-testid="own-key-addresses">
            {#each rules.addresses as address (address.id)}
              <li class="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
                <div class="grid min-w-0 gap-0.5 wrap-anywhere">
                  <p class="font-medium">{address.name}</p>
                  <p class="text-xs text-muted-foreground">{address.address}</p>
                  <p class="text-xs text-muted-foreground">{kindNames[address.kind]}</p>
                </div>
                {#if !rules.areAddressesSetByEnvironment}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={rulesState.isSaving}
                    aria-label={labels.removeNamed(address.name)}
                    onclick={(event) => void remove(address, event.currentTarget as HTMLElement)}
                  >
                    {labels.remove}
                  </Button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        <p class="text-sm text-muted-foreground" role="status" data-testid="own-key-rules-notice">
          {rulesState.notice}
        </p>
      </div>

      {#if !rules.areAddressesSetByEnvironment}
        <form
          class="grid gap-4"
          aria-labelledby="own-key-add-heading"
          bind:this={formElement}
          onsubmit={add}
          novalidate
        >
          <h3 id="own-key-add-heading" class="text-sm font-medium">{labels.addHeading}</h3>
          <div class="grid gap-4 sm:grid-cols-2">
            <AccountFormField
              id="own-key-address-name"
              autocomplete="off"
              label={labels.nameLabel}
              hint={labels.nameHint}
              error={rulesState.fieldErrors.name}
              isDisabled={rulesState.isSaving}
              bind:value={rulesState.newAddress.name}
            />
            <div class="grid content-start gap-1.5">
              <Label for="own-key-address-kind">{assistantSettingsMessages.kindLabel}</Label>
              <select
                id="own-key-address-kind"
                class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                bind:value={rulesState.newAddress.kind}
                disabled={rulesState.isSaving}
              >
                {#each providerKinds as kind (kind)}
                  <option value={kind}>{kindNames[kind]}</option>
                {/each}
              </select>
            </div>
          </div>
          <AccountFormField
            id="own-key-address"
            autocomplete="off"
            label={assistantSettingsMessages.addressLabel}
            hint={assistantSettingsMessages.addressHints[rulesState.newAddress.kind]}
            error={rulesState.fieldErrors.address}
            isDisabled={rulesState.isSaving}
            bind:value={rulesState.newAddress.address}
          />
          <div
            class={rulesState.isUnencrypted ? undefined : "sr-only"}
            role="status"
            data-testid="own-key-address-unencrypted"
          >
            {#if rulesState.isUnencrypted}
              <p class="rounded-md border px-3 py-2 text-sm">{labels.unencrypted}</p>
            {/if}
          </div>
          <div>
            <Button type="submit" variant="outline" disabled={rulesState.isSaving}>
              {labels.add}
            </Button>
          </div>
        </form>
      {/if}
    </div>
  {:else if rulesState.hasLoadFailed}
    <div class="mt-6 grid gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void rulesState.load()}>
          {messages.settingsPages.tryAgain}
        </Button>
      </div>
    </div>
  {:else}
    <p class="mt-6 text-sm text-muted-foreground" role="status">{messages.settingsPages.loading}</p>
  {/if}
</section>

<ConfirmDialog
  bind:isOpen={isRemovalAsked}
  title={labels.removeTitle(askedAddress?.name ?? "")}
  description={labels.removeDescription(askedAddress?.peopleCount ?? 0)}
  cancelLabel={labels.cancel}
  confirmLabel={labels.removeConfirm}
  busyLabel={labels.removing}
  onConfirm={async () =>
    askedAddress === null ? null : await rulesState.removeAddress(askedAddress)}
  onReturnFocus={returnFocus}
/>
