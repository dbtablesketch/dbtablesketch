<script lang="ts">
  // Members from the provider on a team's page (TM-10.1, TM-10.6): which values of the provider's claim
  // bring people into the team, each with a role. The app and the design preview both show it.
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
  import type { InvitedRole } from "#lib/server-api/teams-client.ts";

  import type { ProviderMembersState } from "./provider-members-state.svelte.ts";

  let { providerMembersState }: { providerMembersState: ProviderMembersState } = $props();

  const labels = singleSignOnMessages.team;
  const teamLabels = messages.teamSettings;
  const roles: InvitedRole[] = ["member", "admin"];
  const view = $derived(providerMembersState.view);

  let value = $state("");
  let role = $state<InvitedRole>("member");
  let valueInput = $state<HTMLInputElement | null>(null);
  let headingElement = $state<HTMLElement | null>(null);
  /** The button the question came from, which gets the focus back unless its value is gone. */
  let openerElement: HTMLElement | null = null;

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (await providerMembersState.add({ value, role })) {
      value = "";
    }
    await tick();
    // The next value, or what is wrong with this one.
    valueInput?.focus();
  }
</script>

{#if view.kind !== "hidden"}
  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="provider-members-heading"
  >
    <h2
      id="provider-members-heading"
      tabindex="-1"
      class="text-lg font-semibold tracking-tight wrap-anywhere outline-none"
      bind:this={headingElement}
    >
      {labels.heading(providerMembersState.providerName)}
    </h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

    {#if view.kind === "failed"}
      <div class="mt-4 grid gap-3">
        <FormProblem lines={[labels.failed, view.reason]} />
        <div>
          <Button variant="outline" onclick={() => void providerMembersState.load()}
            >{teamLabels.tryAgain}</Button
          >
        </div>
      </div>
    {:else}
      {#if view.claimValues.length === 0}
        <p class="mt-4 text-sm">{labels.noValues}</p>
      {:else}
        <ul class="mt-4 divide-y rounded-md border text-sm">
          {#each view.claimValues as claimValue (claimValue.value)}
            <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <span class="min-w-0 flex-1 basis-40 font-medium wrap-anywhere"
                >{claimValue.value}</span
              >
              <span class="text-muted-foreground">{teamLabels.roleNames[claimValue.role]}</span>
              <Button
                variant="outline"
                size="sm"
                aria-label={labels.removeValue(claimValue.value)}
                onclick={(event) => {
                  openerElement = event.currentTarget as HTMLElement;
                  providerMembersState.askToRemove(claimValue.value);
                }}>{teamLabels.remove}</Button
              >
            </li>
          {/each}
        </ul>
      {/if}

      <form class="mt-4 grid gap-3" onsubmit={add} novalidate>
        {#if providerMembersState.problem !== null && !providerMembersState.isAskingToRemove}
          <FormProblem lines={[providerMembersState.problem]} />
        {/if}
        <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <AccountFormField
            id="claim-value"
            label={labels.valueLabel}
            hint={labels.valueHint}
            autocomplete="off"
            bind:value
            bind:input={valueInput}
            error={providerMembersState.valueError}
          />
          <div class="grid content-start gap-1.5">
            <Label for="claim-value-role">{teamLabels.role}</Label>
            <select
              id="claim-value-role"
              class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              bind:value={role}
            >
              {#each roles as choice (choice)}
                <option value={choice}>{teamLabels.roleNames[choice]}</option>
              {/each}
            </select>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            disabled={providerMembersState.isBusy || value.trim() === ""}
            aria-busy={providerMembersState.isBusy}>{labels.add}</Button
          >
          <p
            class="min-w-0 text-sm wrap-anywhere text-muted-foreground"
            role="status"
            data-testid="provider-members-notice"
          >
            {providerMembersState.notice}
          </p>
        </div>
      </form>
    {/if}
  </section>
{/if}

<!-- Bound by functions, so a question whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => providerMembersState.isAskingToRemove,
    (isOpen) => {
      if (!isOpen) {
        providerMembersState.closeQuestion();
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      (openerElement?.isConnected ? openerElement : headingElement)?.focus();
    }}
  >
    {#if providerMembersState.removedValue !== null}
      <Dialog.Header>
        <Dialog.Title class="wrap-anywhere"
          >{labels.removeTitle(providerMembersState.removedValue)}</Dialog.Title
        >
        <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground">
          {labels.removeDescription(providerMembersState.removedValue)}
        </Dialog.Description>
      </Dialog.Header>
      {#if providerMembersState.problem !== null && providerMembersState.isAskingToRemove}
        <FormProblem lines={[providerMembersState.problem]} />
      {/if}
      <Dialog.Footer>
        <Button variant="outline" onclick={() => providerMembersState.closeQuestion()}
          >{teamLabels.cancel}</Button
        >
        <Button
          variant="destructive"
          disabled={providerMembersState.isBusy}
          aria-busy={providerMembersState.isBusy}
          onclick={() => void providerMembersState.remove()}>{teamLabels.remove}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
