<script lang="ts">
  // The API tokens that open a team's diagrams (AP-01.7, AP-01.8): whose each is, and Revoke. Its owners and
  // admins see them. The app and the design preview both show it.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { TeamApiToken } from "#lib/server-api/api-tokens-client.ts";

  import ApiTokenList, { revokeButtonId } from "./api-token-list.svelte";
  import RevokeApiTokenDialog from "./revoke-api-token-dialog.svelte";
  import type { TeamApiTokensState } from "./team-api-tokens-state.svelte.ts";

  type Props = {
    tokensState: TeamApiTokensState;
    /** The team's page. */
    teamHref: string;
  };

  let { tokensState, teamHref }: Props = $props();

  const view = $derived(tokensState.view);
  const revocation = $derived(tokensState.revocation);
  let heading = $state<HTMLElement | null>(null);
  /** The token whose question is or was open. */
  let askedToken: TeamApiToken | null = null;

  function askToRevoke(token: TeamApiToken) {
    askedToken = token;
    revocation.ask(token);
  }

  /** To the button that asked, or to the heading when that went with its token. */
  async function focusAfterQuestion() {
    await tick();
    const revokeButton =
      askedToken === null ? null : document.getElementById(revokeButtonId(askedToken.id));
    (revokeButton ?? heading)?.focus();
  }

  async function loadAgain() {
    await tokensState.load();
    await tick();
    // The button went with the failure.
    if (document.activeElement === document.body) {
      heading?.focus();
    }
  }
</script>

<div class="grid gap-6" data-testid="team-api-tokens">
  <div>
    <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
    <a
      href={teamHref}
      class="inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <ArrowLeftIcon aria-hidden="true" class="size-4 shrink-0" />
      <span class="wrap-anywhere">{tokensState.teamName ?? messages.teamSettings.teams}</span>
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </div>

  {#if view.kind === "loading"}
    <p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {:else if view.kind === "not-found"}
    <p class="text-sm">{messages.teamSettings.notFound}</p>
  {:else if view.kind === "refused"}
    <p class="text-sm">{view.reason}</p>
  {:else}
    <section
      class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
      aria-labelledby="team-api-tokens-heading"
    >
      <h2
        bind:this={heading}
        id="team-api-tokens-heading"
        tabindex="-1"
        class="text-lg font-semibold tracking-tight outline-none"
      >
        {labels.heading}
      </h2>
      <p class="mt-1 text-sm text-muted-foreground">{labels.team.description}</p>
      <p class="mt-2 text-sm text-muted-foreground">{labels.team.howToMake}</p>

      <div class="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
        {#if view.kind === "failed"}
          <FormProblem lines={[labels.team.loadFailed, view.reason]} />
          <div>
            <Button variant="outline" onclick={() => void loadAgain()}>{labels.tryAgain}</Button>
          </div>
        {:else}
          {#if view.tokens.length === 0}
            <p class="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              {labels.team.noTokens}
            </p>
          {:else}
            <ApiTokenList
              tokens={view.tokens}
              belongingOf={(token) =>
                tokensState.isOwn(token) ? labels.team.you(token.person.name) : token.person.name}
              isExpired={(token) => tokensState.isExpired(token)}
              revokeLabelOf={(token) => labels.team.revokeNamed(token.name, token.person.name)}
              onRevoke={askToRevoke}
            />
          {/if}
          <p
            class="text-sm wrap-anywhere text-muted-foreground"
            role="status"
            data-testid="token-revoked"
          >
            {revocation.revokedName === null ? "" : labels.revoked(revocation.revokedName)}
          </p>
        {/if}
      </div>
    </section>
  {/if}
</div>

<RevokeApiTokenDialog
  {revocation}
  descriptionOf={(token) =>
    tokensState.isExpired(token)
      ? labels.team.revokeExpiredDescription(token.person.name, token.lastCharacters)
      : labels.team.revokeDescription(token.person.name, token.lastCharacters)}
  onClosed={() => void focusAfterQuestion()}
/>
