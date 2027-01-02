// What a message's text becomes (DS-10.1, DS-10.3).
import { describe, expect, test } from "vitest";

import { maximumDepth } from "./is-slow-to-read.ts";
import type { InlineNode, MessageNode } from "./message-nodes.ts";
import { readMessage } from "./read-message.ts";

function text(characters: string): InlineNode {
  return { type: "text", text: characters };
}

function paragraph(...children: InlineNode[]): MessageNode {
  return { type: "paragraph", children };
}

function link(address: string, characters: string): InlineNode {
  return { type: "link", address, children: [text(characters)] };
}

describe("what is formatted", () => {
  test("DS-10.1 bold, italic and code", () => {
    expect(readMessage("**bold** *italic* `code`")).toEqual([
      paragraph(
        { type: "bold", children: [text("bold")] },
        text(" "),
        { type: "italic", children: [text("italic")] },
        text(" "),
        { type: "code", text: "code" },
      ),
    ]);
  });

  test("DS-10.1 an underscore in a name is no mark", () => {
    expect(readMessage("order_item_id")).toEqual([paragraph(text("order_item_id"))]);
  });

  test("DS-10.1 a code block keeps its lines and spaces", () => {
    expect(readMessage("```sql\nselect *\n  from orders;\n```")).toEqual([
      { type: "codeBlock", text: "select *\n  from orders;" },
    ]);
  });

  test("DS-10.1 a quote, and a quote in it", () => {
    expect(readMessage("> one\n>\n> > two")).toEqual([
      {
        type: "quote",
        children: [paragraph(text("one")), { type: "quote", children: [paragraph(text("two"))] }],
      },
    ]);
  });

  test("DS-10.1 numbered lists keep their first number, and bulleted lists have none", () => {
    expect(readMessage("3. three\n4. four\n   - below")).toEqual([
      {
        type: "list",
        start: 3,
        items: [
          [paragraph(text("three"))],
          [
            paragraph(text("four")),
            { type: "list", start: null, items: [[paragraph(text("below"))]] },
          ],
        ],
      },
    ]);
  });

  test("DS-10.1 each line break is one, however it was typed", () => {
    for (const lineBreak of ["\n", "\r\n", "  \n", "\\\n"]) {
      expect(readMessage(`one${lineBreak}two`)).toEqual([
        paragraph(text("one"), { type: "break" }, text("two")),
      ]);
    }
  });
});

describe("what shows as typed", () => {
  test.each([
    ["a heading", "# Orders **now**"],
    ["an underlined heading", "Orders\n======"],
    ["a thematic break", "* * *"],
    ["an image", "![a **b**](https://other.example/a.png)"],
    ["a definition", "[a]: https://example.com 'x'"],
    ["a block of HTML", '<div class="a">\n  <b>x</b>\n</div>'],
  ])("DS-10.1 %s", (_kind, typed) => {
    expect(readMessage(typed)).toEqual([paragraph(text(typed))]);
  });

  test("DS-10.1 a table keeps its lines", () => {
    expect(readMessage("| a | b |\n| - | - |")).toEqual([
      paragraph(text("| a | b |"), { type: "break" }, text("| - | - |")),
    ]);
  });

  test("DS-10.1 HTML in a line, with the text around it formatted", () => {
    expect(readMessage("<b>x</b> **y**")).toEqual([
      paragraph(text("<b>"), text("x"), text("</b>"), text(" "), {
        type: "bold",
        children: [text("y")],
      }),
    ]);
  });

  test("DS-10.1 HTML in a quote does not repeat the quote's mark", () => {
    expect(readMessage("> <div>\n> x")).toEqual([
      { type: "quote", children: [paragraph(text("<div>\nx"))] },
    ]);
  });

  test("DS-10.1 a link that names a definition", () => {
    expect(readMessage("[a][b]\n\n[b]: https://example.com")).toEqual([
      paragraph(text("[a][b]")),
      paragraph(text("[b]: https://example.com")),
    ]);
  });

  test("DS-10.1 a byte order mark moves nothing", () => {
    expect(readMessage("\uFEFF# Orders")).toEqual([paragraph(text("# Orders"))]);
  });

  test("DS-10.1 what is nested deeper than is drawn", () => {
    const drawn = maximumDepth - 1;
    let nodes = readMessage(`${"> ".repeat(drawn)}**a**`);
    for (let depth = 0; depth < drawn; depth += 1) {
      const quote = nodes[0]!;
      nodes = quote.type === "quote" ? quote.children : [];
    }
    expect(nodes).toEqual([paragraph({ type: "bold", children: [text("a")] })]);

    let deeperNodes = readMessage(`${"> ".repeat(maximumDepth)}**a**`);
    for (let depth = 0; depth < maximumDepth; depth += 1) {
      const quote = deeperNodes[0]!;
      deeperNodes = quote.type === "quote" ? quote.children : [];
    }
    expect(deeperNodes).toEqual([paragraph(text("**a**"))]);

    const tooDeep = `${"> ".repeat(maximumDepth + 1)}**a**`;
    expect(readMessage(tooDeep)).toEqual([paragraph(text(tooDeep))]);
  });

  test("DS-10.1 an empty text is nothing", () => {
    expect(readMessage("")).toEqual([]);
  });
});

describe("links", () => {
  test("DS-10.3 http, https and mailto addresses become links", () => {
    expect(
      readMessage("[a](http://a.example/x) [b](https://b.example/x) [c](mailto:c@c.example)"),
    ).toEqual([
      paragraph(
        link("http://a.example/x", "a"),
        text(" "),
        link("https://b.example/x", "b"),
        text(" "),
        link("mailto:c@c.example", "c"),
      ),
    ]);
  });

  test("DS-10.3 a bare address becomes a link, without the marks after it", () => {
    expect(readMessage("(see https://a.example/x?y=1). <https://b.example/>")).toEqual([
      paragraph(
        text("(see "),
        link("https://a.example/x?y=1", "https://a.example/x?y=1"),
        text("). "),
        link("https://b.example/", "https://b.example/"),
      ),
    ]);
  });

  test("DS-10.3 a text that says another address keeps the real one", () => {
    expect(readMessage("[https://bank.example](https://other.example/)")).toEqual([
      paragraph(link("https://other.example/", "https://bank.example")),
    ]);
  });

  test("DS-10.3 a link in a link shows as typed", () => {
    expect(readMessage("[<https://a.example>](https://b.example/)")).toEqual([
      paragraph(link("https://b.example/", "<https://a.example>")),
    ]);
  });

  test.each([
    "[a](javascript:alert(1))",
    "[a](JaVaScRiPt:alert(1))",
    "[a](java&#115;cript:alert(1))",
    "[a](java&Tab;script:alert(1))",
    "[a](vbscript:x)",
    "[a](data:text/html,x)",
    "[a](ftp://example.com/x)",
    "[a](/d/shop)",
    "[a](//other.example/x)",
    "[a](#top)",
    "[a]()",
  ])("DS-10.3 %s shows as typed", (typed) => {
    expect(readMessage(typed)).toEqual([paragraph(text(typed))]);
  });
});

describe("mentions", () => {
  const ada = { id: "ada", name: "Ada *A*" };
  const omar = { id: "omar", name: "Omar" };
  const mentionOfAda: InlineNode = { type: "mention", name: "Ada *A*", isReader: true };
  const read = (typed: string) => readMessage(typed, [ada, omar], "ada");

  test("DS-09.1 a mention is a node of its own, and the reader's own is marked", () => {
    expect(read("Ask @{ada} or **@{omar}**\n@{deleted}")).toEqual([
      paragraph(
        text("Ask "),
        mentionOfAda,
        text(" or "),
        { type: "bold", children: [{ type: "mention", name: "Omar", isReader: false }] },
        { type: "break" },
        { type: "mention", name: "Deleted account", isReader: false },
      ),
    ]);
  });

  test("DS-09.1 in code it is the name as text", () => {
    expect(read("`@{ada}`\n\n```\n@{omar}\n```")).toEqual([
      paragraph({ type: "code", text: "@Ada *A*" }),
      { type: "codeBlock", text: "@Omar" },
    ]);
  });

  test("DS-09.1 in what shows as typed it is a mention too, and an id of nobody is text", () => {
    expect(read("# @{ada}")).toEqual([paragraph(text("# "), mentionOfAda)]);
    expect(read("@{nobody}")).toEqual([paragraph(text("@{nobody}"))]);
    expect(read(`@{ada}${"*_".repeat(1000)}`)).toEqual([
      paragraph(mentionOfAda, text("*_".repeat(1000))),
    ]);
  });
});
