// Tells the search engines that take part in IndexNow (Bing among them) which pages of the site
// changed with a deploy (#1586; docs/plans/07-site.md, Search engines). It runs twice in website.yml:
// before the deploy, while the live site still has the old pages, it finds the changed ones, and
// after the deploy it sends their addresses. A failure is a warning and never fails the deploy.
//
//     bun scripts/index-now.ts --find-changed website/out
//     CHANGED_ADDRESSES="https://... https://..." bun scripts/index-now.ts --send
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Public by design: `website/public/<key>.txt` on the site shows that its owner sends the addresses. */
export const indexNowKey = "f0ac7fe103617377d71e65865da68f00";

const indexNowAddress = "https://api.indexnow.org/indexnow";

/** The part of `fetch` this needs; a test brings its own. */
export type FetchPage = (address: string, options?: RequestInit) => Promise<Response>;

/** Every page's address in a sitemap. */
export function addressesInSitemap(sitemap: string): string[] {
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address = ""]) => address);
}

/**
 * What a person reads on a page, with its title and description. Left out is what differs with every
 * build (names of scripts) or has nothing to do with the page (menu, footer, the star count).
 */
export function readableText(html: string): string {
  const withoutFrame = new HTMLRewriter()
    .on("script, style, nav, footer, #nd-nav, [data-star-count]", {
      element(element) {
        element.remove();
      },
    })
    .transform(html);
  const texts: string[] = [];
  const addText = {
    text(chunk: { text: string }) {
      texts.push(chunk.text);
    },
  };
  new HTMLRewriter()
    .on("title", addText)
    .on('meta[name="description"]', {
      element(element) {
        texts.push(` ${element.getAttribute("content") ?? ""} `);
      },
    })
    .on("main", addText)
    .transform(withoutFrame);
  return texts.join("").replace(/\s+/g, " ").trim();
}

/** The addresses of the built site's sitemap whose page is new or reads differently than live. */
export async function findChangedAddresses(
  siteFolder: string,
  fetchPage: FetchPage = fetch,
): Promise<string[]> {
  const addresses = addressesInSitemap(readFileSync(join(siteFolder, "sitemap.xml"), "utf8"));
  // The start page comes first (website/lib/sitemap-pages.ts), and the site is all below it.
  const [siteAddress] = addresses;
  if (siteAddress === undefined) {
    throw new Error("The sitemap names no page.");
  }
  const changedAddresses: string[] = [];
  for (const address of addresses) {
    if (!address.startsWith(siteAddress)) {
      throw new Error(`${address} is not below ${siteAddress}.`);
    }
    const builtPage = join(siteFolder, address.slice(siteAddress.length), "index.html");
    const builtText = readableText(readFileSync(builtPage, "utf8"));
    const response = await fetchPage(address, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok && response.status !== 404) {
      throw new Error(`${address} answered ${response.status}.`);
    }
    if (response.status === 404 || readableText(await response.text()) !== builtText) {
      changedAddresses.push(address);
    }
  }
  return changedAddresses;
}

/** Sends the addresses, all of one site, in one request. */
export async function sendAddresses(
  addresses: string[],
  fetchPage: FetchPage = fetch,
): Promise<void> {
  const [firstAddress] = addresses;
  if (firstAddress === undefined) {
    return;
  }
  const { host, origin } = new URL(firstAddress);
  const response = await fetchPage(indexNowAddress, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host,
      key: indexNowKey,
      keyLocation: `${origin}/${indexNowKey}.txt`,
      urlList: addresses,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  // 202: taken, and the key is looked up later.
  if (!response.ok) {
    throw new Error(`IndexNow answered ${response.status}.`);
  }
}

if (import.meta.main) {
  const [mode, siteFolder] = process.argv.slice(2);
  try {
    if (mode === "--find-changed" && siteFolder !== undefined) {
      const changedAddresses = await findChangedAddresses(siteFolder);
      console.log(`${changedAddresses.length} changed pages:`, changedAddresses);
      if (process.env.GITHUB_OUTPUT) {
        appendFileSync(process.env.GITHUB_OUTPUT, `addresses=${changedAddresses.join(" ")}\n`);
      }
    } else if (mode === "--send") {
      const addresses = (process.env.CHANGED_ADDRESSES ?? "").split(" ").filter(Boolean);
      await sendAddresses(addresses);
      console.log(`Sent ${addresses.length} addresses to IndexNow.`);
    } else {
      throw new Error("Use --find-changed <site folder> or --send.");
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.log(`::warning title=IndexNow::Search engines were not told of changes: ${reason}`);
  }
}
