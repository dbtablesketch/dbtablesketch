// The visitor's answer to the one question of the website and the app (WS-11.2, WS-11.3): whether
// their visit may be counted. Whatever is unclear counts as No thanks.

export type UsageChoice = "accepted" | "declined";

/**
 * The name the answer is kept under. The beta's site and app put "next-" in front, as for
 * everything they keep (WS-04.2).
 */
export const usageChoiceName = "dbtablesketch.usage-choice";

export type ChoiceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What the answer depends on. */
export type Visitor = {
  /** Null where the browser blocks it: that is No thanks for this visit. */
  storage: ChoiceStorage | null;
  storageName: string;
  /** Global Privacy Control, which is an answer already given. */
  hasGlobalPrivacyControl: boolean;
  /** Inside another page, which is not ours to ask in. */
  isEmbedded: boolean;
};

/** The parts of a window the visitor is read from. */
export type VisitorWindow = {
  readonly localStorage: ChoiceStorage;
  readonly navigator: object;
  readonly self: unknown;
  readonly top: unknown;
};

/** Reading `localStorage` itself throws where a browser blocks it. */
function storageOf(page: VisitorWindow): ChoiceStorage | null {
  try {
    return page.localStorage ?? null;
  } catch {
    return null;
  }
}

export function visitorOf(page: VisitorWindow, storageName: string = usageChoiceName): Visitor {
  const { navigator } = page;
  return {
    storage: storageOf(page),
    storageName,
    hasGlobalPrivacyControl:
      "globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true,
    isEmbedded: page.self !== page.top,
  };
}

/** The answer, or null while there is none. */
export function readChoice(visitor: Visitor): UsageChoice | null {
  if (visitor.hasGlobalPrivacyControl || visitor.isEmbedded || visitor.storage === null) {
    return "declined";
  }
  try {
    const keptChoice = visitor.storage.getItem(visitor.storageName);
    return keptChoice === "accepted" || keptChoice === "declined" ? keptChoice : null;
  } catch {
    return "declined";
  }
}

/** Keeps the answer, and says whether the browser took it. */
export function keepChoice(visitor: Visitor, choice: UsageChoice): boolean {
  if (visitor.storage === null) {
    return false;
  }
  try {
    visitor.storage.setItem(visitor.storageName, choice);
    return true;
  } catch {
    forgetChoice(visitor.storage, visitor.storageName);
    return false;
  }
}

/** Storage that is full takes no new answer, and an old Accept must not outlive a No thanks. */
function forgetChoice(storage: ChoiceStorage, storageName: string): void {
  try {
    storage.removeItem(storageName);
  } catch {
    // Blocked altogether, which readChoice takes as No thanks.
  }
}

/** Whether the question is to be shown. */
export function shouldAsk(visitor: Visitor): boolean {
  return readChoice(visitor) === null;
}
