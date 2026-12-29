// What somebody typed on a settings page before they went to the provider (TM-08.6, TM-08.9), for when they
// are back. This tab's session storage keeps it, only for the account it was typed in. A draft never has
// a password or anything else that is secret.

export type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** As long as the way to the provider and back may take (TM-08.3). */
const draftLifetimeMilliseconds = 10 * 60 * 1000;

export class TabDraftKeeper<Draft extends { userId: string }> {
  readonly #storageKey: string;
  readonly #readDraft: (kept: Partial<Draft>) => Draft | null;
  readonly #storage: () => TabStorage;
  readonly #now: () => number;

  /** `readDraft` gives the draft's own fields, or null when they are not all there. */
  constructor(
    storageKey: string,
    readDraft: (kept: Partial<Draft>) => Draft | null,
    storage: () => TabStorage = () => sessionStorage,
    now: () => number = Date.now,
  ) {
    this.#storageKey = storageKey;
    this.#readDraft = readDraft;
    this.#storage = storage;
    this.#now = now;
  }

  keep(draft: Draft): void {
    try {
      this.#storage().setItem(this.#storageKey, JSON.stringify({ ...draft, keptAt: this.#now() }));
    } catch {
      // Without storage the person types it again.
    }
  }

  /** The draft of this account, once: it is forgotten with this, also when it is somebody else's. */
  take(userId: string): Draft | null {
    try {
      const keptText = this.#storage().getItem(this.#storageKey);
      this.#storage().removeItem(this.#storageKey);
      return keptText === null ? null : this.#read(JSON.parse(keptText), userId);
    } catch {
      return null;
    }
  }

  #read(kept: (Partial<Draft> & { keptAt?: unknown }) | null, userId: string): Draft | null {
    const keptAt = kept?.keptAt;
    const isFresh =
      typeof keptAt === "number" && Math.abs(this.#now() - keptAt) < draftLifetimeMilliseconds;
    return kept?.userId === userId && isFresh ? this.#readDraft(kept) : null;
  }
}
