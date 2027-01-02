// What somebody typed on /settings/account before they went to the provider (TM-08.6, TM-08.9).
import { storageName } from "#lib/storage/storage-names.ts";

import { TabDraftKeeper, type TabStorage } from "./tab-draft-keeper.ts";

/** What the person went to the provider for. */
export type AskedFor = "connect" | "email" | "password" | "delete";

export type AccountDraft = {
  userId: string;
  askedFor: AskedFor;
  name: string;
  email: string;
  /** The email typed out to delete the account. */
  deleteConfirmation: string;
};

export class AccountDraftKeeper extends TabDraftKeeper<AccountDraft> {
  constructor(storage?: () => TabStorage, now?: () => number) {
    super(storageName("dbtablesketch.account-draft"), readAccountDraft, storage, now);
  }
}

function readAccountDraft(kept: Partial<AccountDraft>): AccountDraft | null {
  const { userId, askedFor, name, email, deleteConfirmation } = kept;
  if (
    userId === undefined ||
    askedFor === undefined ||
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof deleteConfirmation !== "string"
  ) {
    return null;
  }
  return { userId, askedFor, name, email, deleteConfirmation };
}
