// The little of the browser's elements that `answer-section-drawing.ts` uses, for its unit test, which
// has no browser. `html` is written as Svelte writes it on a server, to compare the two.
type FakeNode = FakeElement | FakeText;

export class FakeText {
  parentElement: FakeElement | null = null;
  constructor(public data: string) {}

  get textContent(): string {
    return this.data;
  }
  get html(): string {
    return this.data.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  }
  appendData(more: string): void {
    this.data += more;
  }
  cloneNode(): FakeText {
    return new FakeText(this.data);
  }
  remove(): void {
    this.replaceWith();
  }
  replaceWith(...others: FakeNode[]): void {
    replaceNode(this, others);
  }
}

export class FakeElement {
  parentElement: FakeElement | null = null;
  readonly childNodes: FakeNode[] = [];
  readonly #attributes = new Map<string, string>();
  constructor(readonly name: string) {}

  get tagName(): string {
    return this.name.toUpperCase();
  }
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): FakeNode | null {
    return this.childNodes.at(-1) ?? null;
  }
  get nextSibling(): FakeNode | null {
    const siblings = this.parentElement?.childNodes ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join("");
  }
  set textContent(text: string) {
    this.replaceChildren(new FakeText(text));
  }
  get html(): string {
    const attributes = [...this.#attributes].map(([name, value]) => ` ${name}="${value}"`).join("");
    const beginning = `<${this.name}${attributes}`;
    return this.name === "br"
      ? `${beginning}/>`
      : `${beginning}>${this.childNodes.map((child) => child.html).join("")}</${this.name}>`;
  }
  setAttribute(name: string, value: string): void {
    this.#attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.#attributes.get(name) ?? null;
  }
  append(...children: FakeNode[]): void {
    for (const child of children) {
      child.parentElement = this;
      this.childNodes.push(child);
    }
  }
  replaceChildren(...children: FakeNode[]): void {
    this.childNodes.length = 0;
    this.append(...children);
  }
  remove(): void {
    this.replaceWith();
  }
  replaceWith(...others: FakeNode[]): void {
    replaceNode(this, others);
  }
  cloneNode(): FakeElement {
    const copy = new FakeElement(this.name);
    for (const [name, value] of this.#attributes) {
      copy.setAttribute(name, value);
    }
    copy.append(...this.childNodes.map((child) => child.cloneNode()));
    return copy;
  }
  /** Only for names of elements and attributes that are there, with a comma between them. */
  querySelectorAll(selectors: string): FakeElement[] {
    const wanted = selectors.split(", ");
    return this.childNodes.flatMap((child) => {
      if (child instanceof FakeText) {
        return [];
      }
      const isFound = wanted.some((selector) =>
        selector.startsWith("[")
          ? child.getAttribute(selector.slice(1, -1)) !== null
          : child.name === selector,
      );
      return [...(isFound ? [child] : []), ...child.querySelectorAll(selectors)];
    });
  }
}

function replaceNode(node: FakeNode, others: readonly FakeNode[]): void {
  const parent = node.parentElement!;
  for (const other of others) {
    other.parentElement = parent;
  }
  parent.childNodes.splice(parent.childNodes.indexOf(node), 1, ...others);
  node.parentElement = null;
}

/** What stands in for the page's `document`. */
export const fakeDocument = {
  createElement: (name: string) => new FakeElement(name),
  createTextNode: (text: string) => new FakeText(text),
};
