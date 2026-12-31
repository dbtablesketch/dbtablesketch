// A diagram's HTML file (EX-14), read back without our reader: the policy, the script and the style from
// the file's own text, and the document with Node's zlib. How a browser takes it is in
// `tests/e2e/export-html-file.spec.ts`.
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

import { describe, expect, test } from "vitest";

import { longestLinkLength } from "#lib/features/diagram-links/longest-link.ts";
import { largestSnapshotBytes } from "#lib/features/diagram-links/snapshot-link.ts";
import { diagramHtmlMessages } from "#lib/i18n/diagram-html-messages.ts";

import { writeDiagramHtml, type DiagramHtmlPage } from "./write-diagram-html.ts";

const appAddress = "https://example.test/app/";
const attack = `</script></template></title><img src=x onerror="alert(1)">'"&amp;`;

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

/** Text that hardly compresses, the same in every run. */
function noise(length: number): string {
  let state = 1;
  return Array.from({ length }, () => {
    state = (state * 48_271) % 2_147_483_647;
    return String.fromCharCode(33 + (state % 90));
  }).join("");
}

async function pageOf(documentText: string, page: Partial<DiagramHtmlPage> = {}): Promise<string> {
  const file = await writeDiagramHtml(bytesOf(documentText), {
    appAddress,
    name: "Shop",
    tableCount: 3,
    documentFileName: "shop.dbts.json",
    ...page,
  });
  // Bun, which runs the tests, adds the character set.
  expect(file.type).toMatch(/^text\/html\b/);
  return file.text();
}

/** What stands between the tags of the only element of a name. */
function contentOf(html: string, elementName: string): string {
  const found = [
    ...html.matchAll(new RegExp(`<${elementName}\\b[^>]*>([\\s\\S]*?)</${elementName}>`, "g")),
  ];
  expect(found, elementName).toHaveLength(1);
  return found[0]![1]!;
}

const hashOf = (text: string) => `sha256-${createHash("sha256").update(text).digest("base64")}`;

describe("the HTML file of a diagram", () => {
  test("EX-14.6 the policy is first in the head and allows its own script and style alone", async () => {
    const html = await pageOf("{}");
    const policy =
      /<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1] ??
      "";
    expect(policy.split("; ")).toEqual([
      "default-src 'none'",
      `script-src '${hashOf(contentOf(html, "script"))}'`,
      `style-src '${hashOf(contentOf(html, "style"))}'`,
      "base-uri 'none'",
      "form-action 'none'",
    ]);
    // A browser reads CR LF as LF before it makes the hash.
    expect(html).not.toContain("\r");
  });

  test("EX-14.6 the diagram's name is escaped, and none of its other texts is outside the data", async () => {
    const documentText = JSON.stringify({ name: attack, comment: `zebracomment ${attack}` });
    const html = await pageOf(documentText, { name: attack });
    const escaped =
      "&lt;/script&gt;&lt;/template&gt;&lt;/title&gt;&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&apos;&quot;&amp;amp;";
    expect(contentOf(html, "h1")).toBe(escaped);
    expect(contentOf(html, "title")).toContain(escaped);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("zebracomment");
    expect(contentOf(html, "template")).toMatch(/^[\w-]+$/);
    // Everything but the name and the data is the same for another diagram.
    const withoutDiagram = (page: string, name: string) =>
      page.replaceAll(name, "").replace(contentOf(page, "template"), "");
    expect(withoutDiagram(html, escaped)).toBe(withoutDiagram(await pageOf("{}"), "Shop"));
  });

  test("EX-14.1 it holds the document byte for byte, and is at most 20 KB beside it", async () => {
    for (const documentText of ["{}", JSON.stringify({ name: "Größe, 表" }), noise(300_000)]) {
      const html = await pageOf(documentText);
      const data = contentOf(html, "template");
      const held = inflateRawSync(Buffer.from(data, "base64url")).toString("utf8");
      expect(held === documentText).toBe(true);
      expect(Buffer.byteLength(html) - data.length).toBeLessThanOrEqual(20 * 1024);
    }
  });

  test("EX-14.1 it says how many tables there are and names the address it opens", async () => {
    expect(await pageOf("{}", { tableCount: 1 })).toContain("A database diagram with 1 table<");
    const html = await pageOf("{}", { tableCount: 1200 });
    expect(html).toContain("A database diagram with 1,200 tables<");
    expect(html).toContain(`<span>${appAddress}</span>`);
    expect(html).toContain(
      `<a href="${appAddress}" data-takes-diagram="Open in DBTableSketch">Open DBTableSketch</a>`,
    );
  });

  test("EX-14.4 a diagram too large for a link has a page that says what to do", async () => {
    // The second has a short link, but the app does not unpack that much from one.
    for (const documentText of [noise(longestLinkLength), " ".repeat(largestSnapshotBytes + 1)]) {
      const html = await pageOf(documentText);
      expect(html).toContain(diagramHtmlMessages.tooLargeForLink);
      expect(html).toContain(`<a href="${appAddress}">`);
    }
    expect(await pageOf("{}")).not.toContain(diagramHtmlMessages.tooLargeForLink);
  });

  test("EX-14.4 without its script the page says why, and hides what only the script can do", async () => {
    const html = await pageOf("{}");
    expect(contentOf(html, "noscript")).toBe(`<p>${diagramHtmlMessages.noJavaScript}</p>`);
    const hiddenIds = [...html.matchAll(/<\w+ id="([\w-]+)"[^>]* hidden>/g)].map(([, id]) => id);
    expect(hiddenIds).toEqual(["opens-by-itself", "no-network", "save", "save-failed"]);
    expect(html).toContain('data-saves-diagram-as="shop.dbts.json"');
  });
});
