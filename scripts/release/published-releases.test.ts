import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  checksumProblem,
  copyBinaryFromImage,
  downloadReleaseBinary,
  fetchPublishedReleases,
  type GitHubRelease,
  publishedReleases,
  upgradeTarget,
} from "./published-releases";
import { archiveFileName, packArchive, releaseTargetNamed, sumsFileName } from "./release-assets";

const target = releaseTargetNamed(upgradeTarget);

function gitHubRelease(version: string, changes: Partial<GitHubRelease> = {}): GitHubRelease {
  const assetNames = [archiveFileName(version, target), sumsFileName, "release-manifest.json"];
  return {
    tag_name: `v${version}`,
    draft: false,
    assets: assetNames.map((name) => ({
      name,
      browser_download_url: `https://downloads.example/${version}/${name}`,
    })),
    ...changes,
  };
}

function sha256(content: string | Uint8Array): string {
  return new Bun.CryptoHasher("sha256").update(content).digest("hex");
}

describe("DR-08.1 the list of published releases", () => {
  test("DR-08.1 every release is there, betas too, newest last, and drafts are not", () => {
    const releases = publishedReleases([
      gitHubRelease("0.1.0-beta.10"),
      gitHubRelease("0.1.0"),
      gitHubRelease("0.2.0-beta.1", { draft: true, assets: [] }),
      gitHubRelease("0.1.0-beta.2"),
    ]);
    expect(releases.map((release) => release.name)).toEqual([
      "0.1.0-beta.2",
      "0.1.0-beta.10",
      "0.1.0",
    ]);
    expect(releases[0]?.archiveUrl).toBe(
      `https://downloads.example/0.1.0-beta.2/${archiveFileName("0.1.0-beta.2", target)}`,
    );
    expect(releases[0]?.sumsUrl).toBe("https://downloads.example/0.1.0-beta.2/SHA256SUMS");
  });

  test("DR-08.1 an empty list fails", () => {
    expect(() => publishedReleases([])).toThrow("no published release");
    expect(() => publishedReleases([gitHubRelease("0.1.0", { draft: true })])).toThrow(
      "no published release",
    );
  });

  test("DR-08.1 a release without its files, or not named after a version, is named", () => {
    const releases = [
      gitHubRelease("0.1.0-beta.1"),
      gitHubRelease("0.1.0-beta.2", { assets: [] }),
      gitHubRelease("0.1.0-beta.3", { tag_name: "nightly" }),
    ];
    expect(() => publishedReleases(releases)).toThrow(
      /0\.1\.0-beta\.2 has no SHA256SUMS.*not there yet.*nightly/,
    );
  });

  test("DR-08.1 a release that comes as the Docker image alone is in the list without an archive", () => {
    const [withArchive, imageOnly] = publishedReleases([
      gitHubRelease("0.1.0-beta.3"),
      gitHubRelease("0.1.0-beta.4", {
        assets: [{ name: sumsFileName, browser_download_url: "https://downloads.example/sums" }],
      }),
    ]);
    expect(withArchive?.archiveUrl).not.toBeNull();
    expect(imageOnly?.name).toBe("0.1.0-beta.4");
    expect(imageOnly?.archiveUrl).toBeNull();
  });

  test("DR-08.1 every page of the list is read", async () => {
    const allReleases = Array.from({ length: 101 }, (_, index) =>
      gitHubRelease(`0.1.0-beta.${index + 1}`),
    );
    const readPaths: string[] = [];
    const releases = await fetchPublishedReleases((repositoryPath) => {
      readPaths.push(repositoryPath);
      const page = Number(new URLSearchParams(repositoryPath.split("?")[1]).get("page"));
      return Promise.resolve(allReleases.slice((page - 1) * 100, page * 100));
    });
    expect(releases).toHaveLength(101);
    expect(readPaths).toEqual(["/releases?per_page=100&page=1", "/releases?per_page=100&page=2"]);
  });
});

describe("DR-08.1 the checksum of a release's archive", () => {
  const content = new TextEncoder().encode("the archive");

  test("DR-08.1 the hash SHA256SUMS gives is accepted, any other is not", () => {
    const sums = `${sha256("another")}  other.tar.gz\n${sha256(content)}  server.tar.gz\n`;
    expect(checksumProblem("server.tar.gz", content, sums)).toBeNull();
    expect(checksumProblem("other.tar.gz", content, sums)).toContain("does not have the checksum");
  });

  test("DR-08.1 a file SHA256SUMS does not name exactly once is not accepted", () => {
    const line = `${sha256(content)}  server.tar.gz\n`;
    expect(checksumProblem("server.tar.gz", content, "")).toContain("0 times");
    expect(checksumProblem("server.tar.gz", content, `${line}${line}`)).toContain("2 times");
    expect(checksumProblem("tar.gz", content, line)).toContain("0 times");
  });
});

describe("DR-08.1 the server in a release's image", () => {
  const image = "ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.4";

  test("DR-08.1 it is copied out of the image, and the container is taken away", () => {
    const folder = join(mkdtempSync(join(tmpdir(), "release-image-")), "release");
    const commands: string[][] = [];
    const binaryPath = copyBinaryFromImage("0.1.0-beta.4", folder, (commandArguments) => {
      commands.push(commandArguments);
      return "container-1";
    });
    expect(binaryPath).toBe(join(folder, "dbtablesketch"));
    expect(commands).toEqual([
      ["create", "--quiet", "--platform", "linux/amd64", image],
      ["cp", "container-1:/usr/local/bin/dbtablesketch", binaryPath],
      ["rm", "container-1"],
    ]);
  });

  test("DR-08.1 a release made after the repository's move has its image at the new address", () => {
    const folder = join(mkdtempSync(join(tmpdir(), "release-image-")), "release");
    const commands: string[][] = [];
    copyBinaryFromImage("1.0.0", folder, (commandArguments) => {
      commands.push(commandArguments);
      return "container-1";
    });
    expect(commands[0]?.at(-1)).toBe("ghcr.io/dbtablesketch/dbtablesketch:1.0.0");
  });

  test("DR-08.1 an image that is not there fails and is named", () => {
    const folder = join(tmpdir(), "never-made");
    expect(() =>
      copyBinaryFromImage("0.1.0-beta.4", folder, () => {
        throw new Error("manifest unknown");
      }),
    ).toThrow(`${image}: manifest unknown`);
    expect(existsSync(folder)).toBe(false);
  });
});

describe("DR-08.1 the download of a release", () => {
  const scratchFolder = mkdtempSync(join(tmpdir(), "published-releases-"));
  let fileServer: ReturnType<typeof Bun.serve>;
  let sha256Sums = "";
  const version = "0.1.0-beta.1";
  const archiveName = archiveFileName(version, target);

  beforeAll(() => {
    const binaryPath = join(scratchFolder, "built-binary");
    writeFileSync(binaryPath, "the server");
    const archivePath = packArchive({
      releaseTarget: target,
      binaryPath,
      outFolder: join(scratchFolder, "archives"),
      version,
    });
    const archive = readFileSync(archivePath);
    sha256Sums = `${sha256(archive)}  ${archiveName}\n`;
    fileServer = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (request) =>
        new Response(request.url.endsWith(sumsFileName) ? sha256Sums : new Uint8Array(archive)),
    });
  });

  afterAll(async () => {
    await fileServer.stop(true);
    rmSync(scratchFolder, { recursive: true, force: true });
  });

  function servedRelease() {
    const [release] = publishedReleases([gitHubRelease(version)]);
    if (release === undefined) {
      throw new Error("the release is not in the list");
    }
    const baseUrl = `http://127.0.0.1:${fileServer.port}`;
    return {
      ...release,
      archiveUrl: `${baseUrl}/${archiveName}`,
      sumsUrl: `${baseUrl}/${sumsFileName}`,
    };
  }

  test("DR-08.1 the binary is unpacked only when the checksum is right", async () => {
    const binaryPath = await downloadReleaseBinary(servedRelease(), join(scratchFolder, "right"));
    expect(readFileSync(binaryPath, "utf8")).toBe("the server");

    const rightSums = sha256Sums;
    sha256Sums = `${sha256("another archive")}  ${archiveName}\n`;
    const refusedFolder = join(scratchFolder, "wrong");
    const refusal = await downloadReleaseBinary(servedRelease(), refusedFolder).catch(
      (error: Error) => error.message,
    );
    sha256Sums = rightSums;
    expect(refusal).toContain(`The release ${version} is refused: ${archiveName}`);
    expect(existsSync(refusedFolder)).toBe(false);
  });
});
