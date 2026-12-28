// What somebody typed on /settings/account before they went to the provider (TM-08.6, TM-08.9), for when
// they are back. This tab's session storage keeps it, never with a password, and only for the account
// it was typed in.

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

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const storageKey = "dbtablesketch.account-draft";

/** As long as the way to the provider and back may take (TM-08.3). */
const draftLifetimeMilliseconds = 10 * 60 * 1000;

export class AccountDraftKeeper {
  readonly #storage: () => TabStorage;
  readonly #now: () => number;

  constructor(storage: () => TabStorage = () => sessionStorage, now: () => number = Date.now) {
    this.#storage = storage;
    this.#now = now;
  }

  keep(draft: AccountDraft): void {
    try {
      this.#storage().setItem(storageKey, JSON.stringify({ ...draft, keptAt: this.#now() }));
    } catch {
      // Without storage the person types it again.
    }
  }

  /** The draft of this account, once: it is forgotten with this, also when it is somebody else's. */
  take(userId: string): AccountDraft | null {
    try {
      const keptText = this.#storage().getItem(storageKey);
      this.#storage().removeItem(storageKey);
      return keptText === null ? null : this.#read(JSON.parse(keptText), userId);
    } catch {
      return null;
    }
  }

  #read(kept: Partial<AccountDraft & { keptAt: number }> | null, userId: string) {
    const { askedFor, name, email, deleteConfirmation, keptAt } = kept ?? {};
    const isFresh =
      typeof keptAt === "number" && Math.abs(this.#now() - keptAt) < draftLifetimeMilliseconds;
    if (
      kept?.userId !== userId ||
      !isFresh ||
      askedFor === undefined ||
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof deleteConfirmation !== "string"
    ) {
      return null;
    }
    return { userId, askedFor, name, email, deleteConfirmation };
  }
}
