<script lang="ts">
  // Connecting the account to the provider and disconnecting it (TM-08.6), each after a dialog that asks
  // for the password. It is not there while people can sign in at no provider.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";

  import AccountFormField from "./account-form-field.svelte";
  import type { AccountProviderState } from "./account-provider-state.svelte.ts";
  import FormProblem from "./form-problem.svelte";

  type Props = {
    providerState: AccountProviderState;
    isInstanceAdmin: boolean;
    /** Whether the provider just led back here from Connect. */
    hasJustConnected: boolean;
    /** Called when a dialog opens. */
    onStart: () => void;
    /** Called right before the page is left for the provider. */
    onLeave: () => void;
  };

  let { providerState, isInstanceAdmin, hasJustConnected, onStart, onLeave }: Props = $props();

  const labels = providerSignInMessages.account;
  const settingsLabels = messages.settingsPages;

  const providerName = $derived(providerState.providerName);
  const isConnected = $derived(providerState.isConnected);
  const teamNames = $derived(providerState.account?.teams_from_provider ?? []);

  let isDialogOpen = $state(false);
  /** What the dialog asks; it stays while the dialog fades out. */
  let isDisconnecting = $state(false);
  let password = $state("");
  let passwordInput = $state<HTMLInputElement | null>(null);
  let headingElement = $state<HTMLElement | null>(null);
  let openerElement: HTMLElement | null = null;
  let isDisconnectedNoticeShown = $state(false);
  const notice = $derived.by(() => {
    if (providerName === null) {
      return "";
    }
    if (isDisconnectedNoticeShown) {
      return labels.disconnectedNotice(providerName);
    }
    return hasJustConnected && isConnected ? labels.connectedNotice(providerName) : "";
  });

  function openDialog(event: MouseEvent) {
    openerElement = event.currentTarget as HTMLElement;
    isDisconnecting = isConnected;
    isDisconnectedNoticeShown = false;
    password = "";
    providerState.clearProblems();
    onStart();
    isDialogOpen = true;
  }

  function closeDialog() {
    if (!providerState.isBusy) {
      isDialogOpen = false;
      password = "";
      providerState.clearProblems();
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (isDisconnecting) {
      if (await providerState.disconnect(password)) {
        isDialogOpen = false;
        password = "";
        isDisconnectedNoticeShown = true;
        return;
      }
    } else {
      await providerState.connect(password, onLeave);
    }
    await tick();
    if (providerState.passwordError !== null) {
      passwordInput?.focus();
    }
  }
</script>

{#if providerState.hasLoadFailed}
  <div class="grid gap-3" data-testid="provider-load-failed">
    <FormProblem lines={[labels.loadFailed]} />
    <div>
      <Button variant="outline" onclick={() => void providerState.load()}
        >{settingsLabels.tryAgain}</Button
      >
    </div>
  </div>
{:else if providerName !== null}
  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="provider-connection-heading"
  >
    <h2
      id="provider-connection-heading"
      tabindex="-1"
      class="text-lg font-semibold tracking-tight wrap-anywhere outline-none"
      bind:this={headingElement}
    >
      {labels.heading(providerName)}
    </h2>
    <p class="mt-1 text-sm wrap-anywhere text-muted-foreground">
      {isConnected ? labels.connected(providerName) : labels.notConnected(providerName)}
    </p>
    {#if isConnected && !providerState.canDisconnect(isInstanceAdmin)}
      <p class="mt-4 text-sm">{labels.onlyWay}</p>
    {:else if !isConnected && !providerState.hasPassword}
      <p class="mt-4 text-sm">{labels.cannotConnect}</p>
    {:else}
      <div class="mt-6">
        <Button
          variant="outline"
          class="h-auto min-h-8 max-w-full py-1.5 wrap-anywhere whitespace-normal"
          onclick={openDialog}
          >{isConnected ? labels.disconnect(providerName) : labels.connect(providerName)}</Button
        >
      </div>
    {/if}
    <p
      class={notice === "" ? "sr-only" : "mt-3 text-sm wrap-anywhere text-muted-foreground"}
      role="status"
      data-testid="provider-connection-notice"
    >
      {notice}
    </p>
  </section>
{/if}

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => isDialogOpen,
    (isOpen) => {
      if (!isOpen) {
        closeDialog();
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      (isDisconnectedNoticeShown ? headingElement : openerElement)?.focus();
    }}
  >
    {#if providerName !== null}
      <form class="grid gap-4" onsubmit={submit} novalidate>
        <Dialog.Header>
          <Dialog.Title class="wrap-anywhere"
            >{isDisconnecting
              ? labels.disconnectTitle(providerName)
              : labels.connectTitle(providerName)}</Dialog.Title
          >
          <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground">
            {isDisconnecting
              ? labels.disconnectDescription(providerName)
              : labels.connectDescription(providerName)}
          </Dialog.Description>
        </Dialog.Header>
        {#if isDisconnecting && teamNames.length > 0}
          <p class="text-sm wrap-anywhere" data-testid="teams-ended">
            {labels.teamsEnded(teamNames.join(", "))}
          </p>
        {/if}
        {#if providerState.problem}
          <FormProblem lines={providerState.problem} />
        {/if}
        <AccountFormField
          id="provider-connection-password"
          type="password"
          label={settingsLabels.currentPasswordLabel}
          autocomplete="current-password"
          bind:value={password}
          bind:input={passwordInput}
          error={providerState.passwordError}
          isDisabled={providerState.isBusy}
        />
        <Dialog.Footer>
          <Button variant="outline" disabled={providerState.isBusy} onclick={closeDialog}
            >{settingsLabels.cancel}</Button
          >
          <Button
            type="submit"
            class="h-auto min-h-8 py-1.5 wrap-anywhere whitespace-normal"
            variant={isDisconnecting ? "destructive" : "default"}
            disabled={providerState.isBusy || password === ""}
            aria-busy={providerState.isBusy}
          >
            {#if providerState.isBusy}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />
            {/if}
            {isDisconnecting
              ? labels.disconnect(providerName)
              : providerSignInMessages.continueWith(providerName)}
          </Button>
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
