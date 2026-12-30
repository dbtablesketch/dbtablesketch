// The HTML of a message, rendered without a browser (DS-10.1 to DS-10.3).
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import { attackTexts } from "./attack-texts.ts";
import MessageText from "./message-text.svelte";
import { readMessage, readMessageWithoutLinks } from "./read-message.ts";

const knownElements = new Set("div p br strong em code pre blockquote ol ul li a".split(" "));
const knownAttributes = new Set(
  "class dir start href title target rel role aria-label tabindex".split(" "),
);

/** The HTML between the comments Svelte leaves for the browser. No other comment may be in it. */
function messageHtml(text: string): string {
  const { body } = render(MessageText, { props: { nodes: readMessage(text) } });
  const html = body.split(/<!--[^>]*-->/).join("");
  expect(html).not.toContain("<!--");
  return html;
}

/** The HTML without classes, to compare its elements. */
function messageElements(text: string): string {
  return messageHtml(text).replace(/ class="[^"]*"/g, "");
}

/** Every opening tag, with its attributes. A `<` that was typed is `&lt;` here. */
function openingTags(html: string): { name: string; attributes: Map<string, string> }[] {
  return [...html.matchAll(/<([^\s/>]+)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>/g)].map((tag) => ({
    name: tag[1]!,
    attributes: new Map(
      [...tag[2]!.matchAll(/([^\s=>]+)(?:="([^"]*)")?/g)].map((attribute) => [
        attribute[1]!,
        attribute[2] ?? "",
      ]),
    ),
  }));
}

describe("the elements of a message", () => {
  test.each([
    ["bold", "**a**", "<strong>a</strong>"],
    ["italic", "*a*", "<em>a</em>"],
    ["code", "`a`", "<code>a</code>"],
    ["a line break", "a\nb", "a<br/>b"],
    [
      "a code block, which the keyboard can scroll",
      "```\na\n  b\n```",
      '<pre dir="auto" role="group" aria-label="Code" tabindex="0"><code>a\n  b</code></pre>',
    ],
    ["HTML", "<b>a</b>", "&lt;b>a&lt;/b>"],
  ])("DS-10.1 %s", (_kind, typed, expected) => {
    expect(messageElements(typed)).toContain(expected);
  });

  test("DS-10.1 quotes and lists", () => {
    const names = (text: string) => openingTags(messageHtml(text)).map((tag) => tag.name);
    expect(names("> a")).toEqual(["div", "blockquote", "div", "p"]);
    expect(names("- a")).toEqual(["div", "ul", "li", "div", "p"]);
    expect(names("1. a")).toEqual(["div", "ol", "li", "div", "p"]);
    expect(messageElements("7. a")).toContain('<ol dir="auto" start="7">');
  });

  test("DS-10.1 no space is added around formatted words", () => {
    expect(messageElements("a**b**c*d*`e`[f](https://a.example/)g")).toMatch(
      /<p dir="auto">a<strong>b<\/strong>c<em>d<\/em><code>e<\/code><a [^>]*>f<\/a>g<\/p>/,
    );
  });

  test("DS-10.3 a link opens in a new tab and shows its address in a tooltip", () => {
    const tags = openingTags(messageHtml("[https://bank.example](https://other.example/x)"));
    const { attributes } = tags.find((tag) => tag.name === "a")!;
    expect(attributes.get("href")).toBe("https://other.example/x");
    expect(attributes.get("title")).toBe("https://other.example/x");
    expect(attributes.get("target")).toBe("_blank");
    expect(attributes.get("rel")).toBe("noopener noreferrer nofollow");
  });
});

test.each(attackTexts)("DS-10.2 nothing runs or loads: %j", (attackText) => {
  const html = messageHtml(attackText);
  const tags = openingTags(html);
  // Every `<` left in the HTML belongs to a tag that was looked at, or to its closing one.
  const closingTagCount = html.match(/<\//g)?.length ?? 0;
  expect(html.split("<").length - 1).toBe(tags.length + closingTagCount);
  for (const { name, attributes } of tags) {
    expect(knownElements).toContain(name);
    for (const [attributeName, value] of attributes) {
      expect(knownAttributes).toContain(attributeName);
      if (attributeName === "href") {
        expect(value).toMatch(/^(?:https?|mailto):/);
      }
    }
  }
});

test("DS-09.1 a mention is an element with the name as text, whatever the name holds", () => {
  const nodes = readMessage("@{ada}", [{ id: "ada", name: "<img src=x>" }], "ada");
  const { body } = render(MessageText, { props: { nodes } });
  expect(body).toContain('data-mention="reader"');
  expect(body).toContain("@&lt;img src=x></bdi>");
});

test.each(attackTexts)("AI-01.8 without links nothing is a link: %j", (attackText) => {
  const { body } = render(MessageText, { props: { nodes: readMessageWithoutLinks(attackText) } });
  expect(body).not.toMatch(/<(?:a|img)[\s>]/);
});

test("AI-01.8 without links an address shows as it was typed", () => {
  const typed = "[a](https://a.example/) and https://b.example/ and **bold**";
  expect(readMessageWithoutLinks(typed)).toEqual([
    {
      type: "paragraph",
      children: [
        { type: "text", text: "[a](https://a.example/)" },
        { type: "text", text: " and " },
        { type: "text", text: "https://b.example/" },
        { type: "text", text: " and " },
        { type: "bold", children: [{ type: "text", text: "bold" }] },
      ],
    },
  ]);
});
