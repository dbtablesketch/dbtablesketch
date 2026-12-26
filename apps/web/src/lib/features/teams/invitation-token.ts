// The invitation link's token in this tab (TM-01.3). It stands after the `#`, which no request
// holds, and leaves the address at once; session storage keeps it over a reload and over signing in,
// which leads back to /invite without it.
export const invitationTokenKey = "dbtablesketch.invitation-token";

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The token kept in this tab. Without session storage it lasts as long as the page. */
export class InvitationTokenKeeper {
  readonly #storage: () => TabStorage;

  constructor(storage: () => TabStorage = () => sessionStorage) {
    this.#storage = storage;
  }

  /** The token of the address's hash, which is kept from then on, else the kept one. */
  tokenFor(hash: string): string | null {
    const linkToken = hash.replace(/^#/, "");
    if (linkToken === "") {
      return this.#keptToken();
    }
    try {
      this.#storage().setItem(invitationTokenKey, linkToken);
    } catch {
      // The page still has it: only a reload or signing in needs the link again.
    }
    return linkToken;
  }

  /** Forgets the token: it was used, does not work or the person said no. */
  forget(): void {
    try {
      this.#storage().removeItem(invitationTokenKey);
    } catch {
      // Nothing was kept.
    }
  }

  #keptToken(): string | null {
    try {
      return this.#storage().getItem(invitationTokenKey);
    } catch {
      return null;
    }
  }
}
