// A stand-in for the window, without a browser: what was handed over, the scripts and the cookies.
import type { ChoiceStorage, Visitor } from "./choice";
import type { ContainerPage } from "./load-container";

export type AddedScript = { id: string; async: boolean; src: string };

export type PageForTests = {
  page: ContainerPage;
  scripts: AddedScript[];
  /** Every write to `document.cookie`, in order. */
  cookieWrites: string[];
};

export function pageForTests({ hostname = "dbtablesketch.com", cookies = "" } = {}): PageForTests {
  const scripts: AddedScript[] = [];
  const cookieWrites: string[] = [];
  const document = {
    getElementById: (id: string) => scripts.find((script) => script.id === id) ?? null,
    createElement: () => ({ id: "", async: false, src: "" }),
    head: { append: (script: AddedScript) => scripts.push(script) },
    get cookie() {
      return cookies;
    },
    set cookie(written: string) {
      cookieWrites.push(written);
    },
  };
  const page = { document, location: { hostname } } as unknown as ContainerPage;
  return { page, scripts, cookieWrites };
}

/** What was handed over, with Google's commands as arrays. */
export function handedOver(page: ContainerPage): unknown[] {
  return (page.dataLayer ?? []).map((entry) =>
    Object.prototype.toString.call(entry) === "[object Arguments]"
      ? Array.from(entry as ArrayLike<unknown>)
      : entry,
  );
}

export function memoryStorage(): ChoiceStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => void values.set(name, value),
    removeItem: (name) => void values.delete(name),
  };
}

export function visitorForTests(changes: Partial<Visitor> = {}): Visitor {
  return {
    storage: memoryStorage(),
    storageName: "dbtablesketch.usage-choice",
    hasGlobalPrivacyControl: false,
    isEmbedded: false,
    ...changes,
  };
}
