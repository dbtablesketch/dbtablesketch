<script lang="ts">
  // One's own API tokens (AP-01.8): the list, New token and Revoke, and a sentence while the admin has the
  // API turned off (AP-10.8), and how to connect an agent while it is on (MC-05.3). The app at /settings/tokens and the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { AccountProviderState } from "#lib/features/accounts/account-provider-state.svelte.ts";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";
  import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";

  import ApiTokenList, { revokeButtonId } from "./api-token-list.svelte";
  import type { ApiTokensState } from "./api-tokens-state.svelte.ts";
  import ConnectAnAgent from "./connect-an-agent.svelte";
  import NewApiTokenDialog from "./new-api-token-dialog.svelte";
  import type { NewApiTokenState } from "./new-api-token-state.svelte.ts";
  import RevokeApiTokenDialog from "./revoke-api-token-dialog.svelte";

  type Props = {
    tokensState: ApiTokensState;
    newTokenState: NewApiTokenState;
    /** How the account signs in, for the password or the provider in New token. */
    providerState: AccountProviderState;
    /** Leads through signing in at the provider again, back to this page (TM-08.9). */
    onSignInAgain: () => void;
    /** Where this page was opened, for an agent to connect to while the server has no public address. */
    openedAddress: string;
  };

  let { tokensState, newTokenState, providerState, onSignInAgain, openedAddress }: Props = $props();

  const view = $derived(tokensState.view);
  let newTokenButton = $state<HTMLElement | null>(null);
  /** The token whose question is or was open. */
  let askedToken: ApiToken | null = null;

  function askToRevoke(token: ApiToken) {
    askedToken = token;
    tokensState.revocation.ask(token);
  }

  /** To the button that asked, or to New token when that went with its token. */
  async function focusAfterQuestion() {
    await tick();
    const revokeButton =
      askedToken === null ? null : document.getElementById(revokeButtonId(askedToken.id));
    (revokeButton ?? newTokenButton)?.focus();
  }
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="api-tokens-heading"
  data-testid="own-api-tokens"
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <h2 id="api-tokens-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
    {#if view.kind === "ready"}
      <Button bind:ref={newTokenButton} onclick={() => newTokenState.open()}>
        <PlusIcon aria-hidden="true" />{labels.newToken}
      </Button>
    {/if}
  </div>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>
  <p class="mt-2 text-sm wrap-anywhere text-muted-foreground">{labels.howToUse}</p>

  <div class="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
    {#if view.kind === "loading"}
      <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
      </p>
    {:else if view.kind === "failed"}
      <FormProblem lines={[labels.loadFailed, view.reason]} />
      <div>
        <Button variant="outline" onclick={() => void tokensState.load()}>{labels.tryAgain}</Button>
      </div>
    {:else}
      {#if !view.apiAccess.isOpen}
        <div class="rounded-md border bg-muted/50 p-3 text-sm" data-testid="api-closed">
          <p class="font-medium">{labels.apiClosed}</p>
          <p class="mt-1">{labels.apiClosedHint}</p>
        </div>
      {/if}
      {#if view.tokens.length === 0}
        <p class="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          {labels.noTokens}
        </p>
      {:else}
        <ApiTokenList
          tokens={view.tokens}
          belongingOf={(token) => tokensState.placeNameOf(token)}
          isExpired={(token) => tokensState.isExpired(token)}
          onRevoke={askToRevoke}
        />
      {/if}
      <p
        class="text-sm wrap-anywhere text-muted-foreground"
        role="status"
        data-testid="token-revoked"
      >
        {tokensState.revocation.revokedName === null
          ? ""
          : labels.revoked(tokensState.revocation.revokedName)}
      </p>
    {/if}
  </div>
</section>

{#if view.kind === "ready" && view.apiAccess.isOpen}
  <ConnectAnAgent serverAddress={view.apiAccess.publicUrl ?? openedAddress} />
{/if}

<NewApiTokenDialog
  {newTokenState}
  teams={tokensState.teams}
  hasPassword={providerState.hasPassword}
  providerName={providerState.providerName ?? providerSignInMessages.unnamedProvider}
  isSigningInAgain={providerState.isBusy}
  signInAgainProblem={providerState.problem}
  {onSignInAgain}
  onClosed={() => newTokenButton?.focus()}
/>
<RevokeApiTokenDialog
  revocation={tokensState.revocation}
  descriptionOf={(token) =>
    tokensState.isExpired(token)
      ? labels.revokeExpiredDescription(token.lastCharacters)
      : labels.revokeDescription(token.lastCharacters)}
  onClosed={() => void focusAfterQuestion()}
/>
