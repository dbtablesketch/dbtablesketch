// Whether the start page still offers the guided tour (NV-10.1). Either button of the card answers it for
// good, and so does a diagram that was seen once, so deleting the last one does not bring the card. Kept
// in this browser, on a server for the account.
import {
  browserStorage,
  type PreferencesStorage,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { storageName } from "#lib/storage/storage-names.ts";

const answeredValue = "answered";

const offerKey = (accountId: string | null) =>
  accountId === null
    ? storageName("dbtablesketch.tour-offer")
    : storageName(`dbtablesketch.tour-offer.${accountId}`);

export class TourOffer {
  readonly #key: string;
  readonly #storage: PreferencesStorage | null;
  #isAnswered = $state(false);

  /** `accountId` is null without a server, where the browser is the person. */
  constructor(
    accountId: string | null = null,
    storage: PreferencesStorage | null = browserStorage(),
  ) {
    this.#key = offerKey(accountId);
    this.#storage = storage;
    try {
      this.#isAnswered = storage?.getItem(this.#key) === answeredValue;
    } catch {
      // Storage can be blocked (private windows): the card then comes with each visit.
    }
  }

  get isAnswered(): boolean {
    return this.#isAnswered;
  }

  answer(): void {
    if (this.#isAnswered) {
      return;
    }
    this.#isAnswered = true;
    try {
      this.#storage?.setItem(this.#key, answeredValue);
    } catch {
      // As above: the answer then lasts for this page.
    }
  }
}
