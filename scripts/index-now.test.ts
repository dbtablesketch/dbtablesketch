import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  addressesInSitemap,
  findChangedAddresses,
  indexNowKey,
  readableText,
  sendAddresses,
} from "./index-now";

const siteAddress = "https://diagrams.example.com/";

/** A page as the site builds it, with what differs in every build: a script's name, the stars. */
function pageHtml(text: string, build = "one"): string {
  return `<!DOCTYPE html><html><head><title>Docs</title><meta name="description" content="About docs"/><script src="/${build}.js"></script></head><body><main><header id="nd-nav"><nav>Menu ${build}</nav><span data-star-count>${build}</span></header><article><header>Top</header><p>${text}</p></article><footer>${build}</footer></main><script>"${build}"</script></body></html>`;
}

let siteFolder = "";

beforeEach(() => {
  siteFolder = mkdtempSync(join(tmpdir(), "index-now-"));
});

afterEach(() => {
  rmSync(siteFolder, { recursive: true, force: true });
});

function writeSite(pages: Record<string, string>): void {
  const locations = Object.keys(pages).map((path) => `<url><loc>${siteAddress}${path}</loc></url>`);
  writeFileSync(join(siteFolder, "sitemap.xml"), `<urlset>${locations.join("\n")}</urlset>`);
  for (const [path, text] of Object.entries(pages)) {
    mkdirSync(join(siteFolder, path), { recursive: true });
    writeFileSync(join(siteFolder, path, "index.html"), pageHtml(text, "two"));
  }
}

test("the site has the key's file, with the key alone in it", () => {
  expect(indexNowKey).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
  const keyFile = join(import.meta.dir, "..", "website", "public", `${indexNowKey}.txt`);
  expect(readFileSync(keyFile, "utf8").trim()).toBe(indexNowKey);
});

test("a page reads the same after a build that changed only its frame", () => {
  expect(readableText(pageHtml("Tables"))).toBe("Docs About docs TopTables");
  expect(readableText(pageHtml("Tables", "two"))).toBe(readableText(pageHtml("Tables")));
  expect(addressesInSitemap(`<loc>${siteAddress}</loc>\n<loc>${siteAddress}docs/</loc>`)).toEqual([
    siteAddress,
    `${siteAddress}docs/`,
  ]);
});

test("only new pages and pages with another text are found", async () => {
  writeSite({ "": "Start", "docs/": "New text", "examples/": "A new page" });
  const livePages: Record<string, string> = { "": "Start", "docs/": "Old text" };
  const changedAddresses = await findChangedAddresses(siteFolder, async (address) => {
    const liveText = livePages[address.slice(siteAddress.length)];
    return liveText === undefined
      ? new Response("", { status: 404 })
      : new Response(pageHtml(liveText));
  });
  expect(changedAddresses).toEqual([`${siteAddress}docs/`, `${siteAddress}examples/`]);
});

test("a live site that is down names no page as changed", async () => {
  writeSite({ "": "Start" });
  const answer = findChangedAddresses(siteFolder, async () => new Response("", { status: 503 }));
  await expect(answer).rejects.toThrow("503");
});

test("the addresses go out in one request with the key and where it is", async () => {
  const requests: { address: string; body: unknown }[] = [];
  const answerWith = (status: number) => async (address: string, options?: RequestInit) => {
    requests.push({ address, body: JSON.parse(String(options?.body)) });
    return new Response(null, { status });
  };
  await sendAddresses([], answerWith(200));
  expect(requests).toEqual([]);

  await sendAddresses([`${siteAddress}docs/`], answerWith(202));
  expect(requests).toEqual([
    {
      address: "https://api.indexnow.org/indexnow",
      body: {
        host: "diagrams.example.com",
        key: indexNowKey,
        keyLocation: `${siteAddress}${indexNowKey}.txt`,
        urlList: [`${siteAddress}docs/`],
      },
    },
  ]);
  await expect(sendAddresses([siteAddress], answerWith(403))).rejects.toThrow("403");
});
