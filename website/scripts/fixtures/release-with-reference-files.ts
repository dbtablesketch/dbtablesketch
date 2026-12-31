// Fixture releases that carry the descriptions of the API and the tools (WS-08.1), made from the
// one in `releases/beta-with-manifest.json`, which has neither. They hold the server's files as
// they are in the repository, so no copy of them grows old here.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type ReferenceFileName, referenceFiles } from "../../../scripts/release/reference-files";
import { sha256SumsText, sumsFileName } from "../../../scripts/release/release-assets";
import type { ReleasesFixture } from "../fetch-shown-release";

const repositoryRoot = join(import.meta.dir, "..", "..", "..");

function sha256OfText(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

/** The text of the server's file that a release carries under this name. */
export function serverReferenceText(fileName: ReferenceFileName): string {
  const file = referenceFiles.find((candidate) => candidate.fileName === fileName);
  return readFileSync(join(repositoryRoot, file?.sourcePath ?? ""), "utf8");
}

/** The beta with these files among its assets and in its SHA256SUMS, each with its text. */
export function releaseWithReferenceFiles(
  textsByName: Partial<Record<ReferenceFileName, string>>,
): ReleasesFixture {
  const fixturePath = join(import.meta.dir, "releases", "beta-with-manifest.json");
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as ReleasesFixture;
  addReferenceFiles(fixture, fixture.releases[0]?.tag_name ?? "", textsByName);
  return fixture;
}

/** Puts these files among the assets of the fixture's release with this tag, and in its SHA256SUMS. */
export function addReferenceFiles(
  fixture: ReleasesFixture,
  tag: string,
  textsByName: Partial<Record<ReferenceFileName, string>>,
): void {
  const release = fixture.releases.find((candidate) => candidate.tag_name === tag);
  const sumsAsset = release?.assets.find((asset) => asset.name === sumsFileName);
  if (release === undefined || sumsAsset === undefined) {
    throw new Error(`The fixture has no release ${tag} with ${sumsFileName}`);
  }
  let sumsText = fixture.assetTexts[sumsAsset.browser_download_url] ?? "";
  for (const [fileName, text] of Object.entries(textsByName)) {
    const sha256 = sha256OfText(text);
    const downloadUrl = sumsAsset.browser_download_url.replace(sumsFileName, fileName);
    release.assets.push({
      name: fileName,
      size: Buffer.byteLength(text),
      browser_download_url: downloadUrl,
      digest: `sha256:${sha256}`,
    });
    fixture.assetTexts[downloadUrl] = text;
    sumsText += sha256SumsText([{ file_name: fileName, sha256 }]);
  }
  fixture.assetTexts[sumsAsset.browser_download_url] = sumsText;
  sumsAsset.size = Buffer.byteLength(sumsText);
  sumsAsset.digest = `sha256:${sha256OfText(sumsText)}`;
}
