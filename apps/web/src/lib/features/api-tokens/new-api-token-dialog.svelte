<script lang="ts">
  // New token (AP-01.8): its name, place, scope and lifetime, with the password or, without one, a sign-in
  // at the provider again (TM-08.9). Then the token, once.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import SignInAgain from "#lib/features/accounts/sign-in-again.svelte";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";
  import { apiTokenLifetimesInDays, apiTokenScopes } from "#lib/server-api/api-tokens-client.ts";
  import type { Team } from "#lib/server-api/teams-client.ts";

  import IssuedApiToken from "./issued-api-token.svelte";
  import type { NewApiTokenState } from "./new-api-token-state.svelte.ts";

  type Props = {
    newTokenState: NewApiTokenState;
    /** The person's teams, each a place beside Personal. */
    teams: Team[];
    hasPassword: boolean;
    /** What the provider is called, for an account without a password. */
    providerName: string;
    isSigningInAgain: boolean;
    /** Why the way to the provider did not start. */
    signInAgainProblem: string[] | null;
    onSignInAgain: () => void;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let {
    newTokenState,
    teams,
    hasPassword,
    providerName,
    isSigningInAgain,
    signInAgainProblem,
    onSignInAgain,
    onClosed,
  }: Props = $props();

  const formId = $props.id();
  const selectClass =
    "h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-50";
  let nameInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);

  async function makeToken(event: SubmitEvent) {
    event.preventDefault();
    await newTokenState.make(hasPassword);
    await tick();
    if (newTokenState.fieldErrors.name !== undefined) {
      nameInput?.focus();
    } else if (newTokenState.fieldErrors.current_password !== undefined) {
      passwordInput?.focus();
    }
  }
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => newTokenState.isOpen,
    (isOpen) => {
      if (!isOpen) {
        newTokenState.close();
      }
    }
  }
>
  <!-- A click beside the dialog does not lose the token. -->
  <Dialog.Content
    class="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md"
    interactOutsideBehavior={newTokenState.issuedText === null ? "close" : "ignore"}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if newTokenState.issuedText !== null}
      <IssuedApiToken text={newTokenState.issuedText} onDone={() => newTokenState.close()} />
    {:else}
      <form class="grid grid-cols-[minmax(0,1fr)] gap-4" onsubmit={makeToken} novalidate>
        <Dialog.Header>
          <Dialog.Title>{labels.newToken}</Dialog.Title>
          <Dialog.Description class="text-sm text-muted-foreground">
            {labels.newTokenDescription}
          </Dialog.Description>
        </Dialog.Header>
        {#if newTokenState.problem}
          <FormProblem lines={newTokenState.problem} />
        {/if}
        {#if newTokenState.isDraftNoticeShown}
          <p class="text-sm" role="status" data-testid="token-draft-kept">{labels.draftKept}</p>
        {/if}
        <AccountFormField
          id="new-token-name"
          label={labels.nameLabel}
          autocomplete="off"
          hint={labels.nameHint}
          bind:value={newTokenState.name}
          bind:input={nameInput}
          error={newTokenState.fieldErrors.name}
          isDisabled={newTokenState.isMaking}
        />
        <div class="grid gap-1.5">
          <label for="{formId}-place" class="text-sm font-medium">{labels.placeLabel}</label>
          <select
            id="{formId}-place"
            class={selectClass}
            aria-describedby="{formId}-place-hint"
            bind:value={newTokenState.teamId}
            disabled={newTokenState.isMaking}
          >
            <option value={null}>{labels.personal}</option>
            {#each teams as team (team.id)}
              <option value={team.id}>{team.name}</option>
            {/each}
          </select>
          <p id="{formId}-place-hint" class="text-xs text-muted-foreground">{labels.placeHint}</p>
        </div>
        <div role="radiogroup" aria-labelledby="{formId}-scope" class="grid gap-1.5">
          <span id="{formId}-scope" class="text-sm font-medium">{labels.scopeLabel}</span>
          {#each apiTokenScopes as scope (scope)}
            <label
              class="flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="{formId}-scope-choice"
                value={scope}
                bind:group={newTokenState.scope}
                disabled={newTokenState.isMaking}
                aria-labelledby="{formId}-{scope}"
                aria-describedby="{formId}-{scope}-hint"
                class="mt-0.5 shrink-0 accent-(--blueprint) outline-none"
              />
              <span class="grid">
                <span id="{formId}-{scope}" class="text-sm font-medium"
                  >{labels.scopeNames[scope]}</span
                >
                <span id="{formId}-{scope}-hint" class="text-xs text-foreground/80"
                  >{labels.scopeHints[scope]}</span
                >
              </span>
            </label>
          {/each}
        </div>
        <div class="grid gap-1.5">
          <label for="{formId}-lifetime" class="text-sm font-medium">{labels.lifetimeLabel}</label>
          <select
            id="{formId}-lifetime"
            class={selectClass}
            bind:value={newTokenState.lifetimeInDays}
            disabled={newTokenState.isMaking}
          >
            {#each apiTokenLifetimesInDays as days (days)}
              <option value={days}>{labels.lifetimeNames[days]}</option>
            {/each}
          </select>
        </div>
        {#if hasPassword}
          <AccountFormField
            id="new-token-password"
            type="password"
            label={labels.passwordLabel}
            autocomplete="current-password"
            bind:value={newTokenState.password}
            bind:input={passwordInput}
            error={newTokenState.fieldErrors.current_password}
            isDisabled={newTokenState.isMaking}
          />
        {:else if newTokenState.isSignInAgainNeeded}
          {#if signInAgainProblem}
            <FormProblem lines={signInAgainProblem} />
          {/if}
          <SignInAgain {providerName} isBusy={isSigningInAgain} {onSignInAgain} />
        {:else}
          <p class="text-sm wrap-anywhere text-muted-foreground">
            {providerSignInMessages.account.deleteHint(providerName)}
          </p>
        {/if}
        <Dialog.Footer>
          <Button
            variant="outline"
            disabled={newTokenState.isMaking}
            onclick={() => newTokenState.close()}>{labels.cancel}</Button
          >
          <Button
            type="submit"
            disabled={newTokenState.isMaking}
            aria-busy={newTokenState.isMaking}
          >
            {#if newTokenState.isMaking}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.makingToken}
            {:else}
              {labels.makeToken}
            {/if}
          </Button>
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
