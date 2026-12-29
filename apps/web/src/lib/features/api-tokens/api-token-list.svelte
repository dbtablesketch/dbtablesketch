<script lang="ts" module>
  /** The Revoke button of a token, which gets the focus back when its question is cancelled. */
  export const revokeButtonId = (tokenId: string) => `revoke-token-${tokenId}`;
</script>

<script lang="ts" generics="Token extends ApiToken">
  // The tokens with what tells them apart (AP-01.8): name, place or person, scope, last characters, expiry and last
  // use, each with Revoke. An expired one is marked.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import {
    describeCheckTime,
    describeReleaseDate,
  } from "#lib/features/settings/update-check-text.ts";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";
  import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";

  type Props = {
    tokens: Token[];
    /** The place it opens in one's own list, and its person in a team's. */
    belongingOf: (token: Token) => string;
    isExpired: (token: Token) => boolean;
    /** What the token's Revoke is called, for whoever does not see its row. */
    revokeLabelOf?: (token: Token) => string;
    onRevoke: (token: Token) => void;
  };

  let {
    tokens,
    belongingOf,
    isExpired,
    revokeLabelOf = ({ name }) => labels.revokeNamed(name),
    onRevoke,
  }: Props = $props();
</script>

<ul class="divide-y rounded-md border" aria-label={labels.heading}>
  {#each tokens as token (token.id)}
    <li class="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
      <div class="grid min-w-0 gap-1">
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="min-w-0 font-medium wrap-anywhere">{token.name}</span>
          {#if isExpired(token)}
            <span
              class="rounded-full border border-destructive/50 px-2 py-0.5 text-xs leading-4 font-medium text-destructive"
              >{labels.expired}</span
            >
          {/if}
        </p>
        <p class="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">
          <span class="wrap-anywhere">{belongingOf(token)}</span>
          <span>{labels.scopeNames[token.scope]}</span>
          <span>{labels.endsIn(token.lastCharacters)}</span>
        </p>
        <p class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground">
          <span
            >{isExpired(token)
              ? labels.expiredOn(describeReleaseDate(token.expiresAt))
              : labels.expires(describeReleaseDate(token.expiresAt))}</span
          >
          <span
            >{token.lastUsedAt === null
              ? labels.neverUsed
              : labels.lastUsed(describeCheckTime(token.lastUsedAt))}</span
          >
        </p>
      </div>
      <Button
        id={revokeButtonId(token.id)}
        variant="outline"
        size="sm"
        aria-label={revokeLabelOf(token)}
        onclick={() => onRevoke(token)}>{labels.revoke}</Button
      >
    </li>
  {/each}
</ul>
