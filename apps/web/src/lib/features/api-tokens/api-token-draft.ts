// What somebody chose for a new token before they went to the provider to show that it is them (TM-08.9).
// The token is made after that, so there is none to keep.
import { TabDraftKeeper, type TabStorage } from "#lib/features/accounts/tab-draft-keeper.ts";
import {
  apiTokenLifetimesInDays,
  apiTokenScopes,
  type ApiTokenLifetimeInDays,
  type ApiTokenScope,
} from "#lib/server-api/api-tokens-client.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export type ApiTokenDraft = {
  userId: string;
  name: string;
  teamId: string | null;
  scope: ApiTokenScope;
  lifetimeInDays: ApiTokenLifetimeInDays;
};

export class ApiTokenDraftKeeper extends TabDraftKeeper<ApiTokenDraft> {
  constructor(storage?: () => TabStorage, now?: () => number) {
    super(storageName("dbtablesketch.api-token-draft"), readApiTokenDraft, storage, now);
  }
}

function readApiTokenDraft(kept: Partial<ApiTokenDraft>): ApiTokenDraft | null {
  const { userId, name, teamId } = kept;
  const scope = apiTokenScopes.find((knownScope) => knownScope === kept.scope);
  const lifetimeInDays = apiTokenLifetimesInDays.find((days) => days === kept.lifetimeInDays);
  if (
    userId === undefined ||
    typeof name !== "string" ||
    (teamId !== null && typeof teamId !== "string") ||
    scope === undefined ||
    lifetimeInDays === undefined
  ) {
    return null;
  }
  return { userId, name, teamId, scope, lifetimeInDays };
}
