// The token of a mailed or copied link in this tab (TM-01.3, AC-06.1). It stands after the `#`, which no
// request holds, and leaves the address at once; session storage keeps it over a reload and over
// signing in, which leads back to the page without it.

import { storageName } from "#lib/storage/storage-names.ts";

/** Where the tab keeps each link's token. */
export const linkTokenKeys = {
  invitation: storageName("dbtablesketch.invitation-token"),
  emailConfirmation: storageName("dbtablesketch.email-confirmation-token"),
} as const;

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The token kept in this tab. Without session storage it lasts as long as the page. */
export class LinkTokenKeeper {
  readonly #storageKey: string;
  readonly #storage: () => TabStorage;

  constructor(link: keyof typeof linkTokenKeys, storage: () => TabStorage = () => sessionStorage) {
    this.#storageKey = linkTokenKeys[link];
    this.#storage = storage;
  }

  /** The token of the opened link, which is kept from then on, else (an empty one) the kept one. */
  tokenFor(linkToken: string): string | null {
    if (linkToken === "") {
      return this.#keptToken();
    }
    try {
      this.#storage().setItem(this.#storageKey, linkToken);
    } catch {
      // The page still has it: only a reload or signing in needs the link again.
    }
    return linkToken;
  }

  /** Forgets the token: it was used, does not work or the person said no. */
  forget(): void {
    try {
      this.#storage().removeItem(this.#storageKey);
    } catch {
      // Nothing was kept.
    }
  }

  #keptToken(): string | null {
    try {
      return this.#storage().getItem(this.#storageKey);
    } catch {
      return null;
    }
  }
}
