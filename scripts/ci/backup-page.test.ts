import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  findBlock,
  findPublishedImage,
  isMissingImage,
  readCodeBlocks,
  readPageCommands,
  restoreDifferences,
  splitAfterPull,
  withImageVersion,
  withPublishedImage,
} from "./backup-page";

const pagesFolder = join(import.meta.dir, "..", "..", "docs", "wiki", "self-hosting");

function readPage(pageName: string): string {
  return readFileSync(join(pagesFolder, pageName), "utf8");
}

const page = [
  "## Backup",
  "",
  "```sh",
  "docker stop server",
  "```",
  "",
  "### Restore it",
  "",
  "1. With Compose:",
  "",
  "   ```sh",
  "   docker compose pull",
  "   docker compose up -d",
  "   ```",
  "",
  "## Settings",
  "",
  "```yaml",
  "services:",
  "  server:",
  "```",
].join("\n");

describe("DR-08.2 reading the backup page", () => {
  test("DR-08.2 blocks come with the headings above them and without a list's indent", () => {
    expect(readCodeBlocks(page)).toEqual([
      { headings: ["Backup"], language: "sh", code: "docker stop server" },
      {
        headings: ["Backup", "Restore it"],
        language: "sh",
        code: "docker compose pull\ndocker compose up -d",
      },
      { headings: ["Settings"], language: "yaml", code: "services:\n  server:" },
    ]);
  });

  test("DR-08.2 a heading or a block that is gone fails and names it", () => {
    expect(() => findBlock("page.md", page, { headings: ["Upgrade"] })).toThrow(
      'page.md has 0 `sh` blocks under "Upgrade", not 1.',
    );
    expect(() => findBlock("page.md", page, { headings: ["Settings"] })).toThrow(
      'page.md has 0 `sh` blocks under "Settings", not 1.',
    );
    expect(() =>
      findBlock("page.md", `${page}\n\`\`\`yaml\nmore:\n\`\`\``, {
        headings: ["Settings"],
        language: "yaml",
      }),
    ).toThrow('page.md has 2 `yaml` blocks under "Settings", not 1.');
  });

  test("DR-08.2 the pages of the docs have every command", () => {
    const { sqlite, postgresql, composeFile } = readPageCommands(readPage);
    expect(sqlite.start).toStartWith("docker run -d --name dbtablesketch ");
    expect(sqlite.backUp).toContain("tar -czf");
    expect(sqlite.restore).toContain("tar -xzf");
    expect(postgresql.start).toBe("docker compose up -d");
    expect(postgresql.backUp).toContain("pg_dump");
    expect(postgresql.restore).toContain("pg_restore");
    expect(composeFile).toContain("image: postgres:");
    for (const { upgrade } of [sqlite, postgresql]) {
      expect(() => splitAfterPull(upgrade)).not.toThrow();
    }
    expect(() => withImageVersion(sqlite.goBack, "0.1.0-beta.1")).not.toThrow();
    expect(() => withImageVersion(composeFile, "0.1.0-beta.1")).not.toThrow();
  });

  test("DR-08.2 the backup page without any one of its blocks fails", () => {
    const backupPage = readPage("backup-and-upgrade.md");
    // Nobody follows this section here: it starts from the file of an old beta, not from an image.
    const fromFileSection = /^### From a file to Docker\n[\s\S]*?(?=^#{2,3} )/m;
    const shellBlocks = /^ *```sh\n[\s\S]*?^ *```$/gm;
    expect(backupPage.match(fromFileSection)?.[0].match(shellBlocks)).toHaveLength(2);
    const blocks = backupPage.replace(fromFileSection, "").match(shellBlocks) ?? [];
    expect(blocks).toHaveLength(8);
    for (const block of blocks) {
      const pageWithout = backupPage.replace(block, () => "");
      expect(
        () =>
          readPageCommands((pageName) =>
            pageName === "backup-and-upgrade.md" ? pageWithout : readPage(pageName),
          ),
        block,
      ).toThrow("backup-and-upgrade.md has 0 `sh` blocks");
    }
  });
});

describe("DR-08.2 following the backup page", () => {
  test("DR-08.2 the upgrade is split after its pull", () => {
    expect(splitAfterPull("docker compose pull\ndocker compose up -d")).toEqual({
      pull: "docker compose pull",
      replace: "docker compose up -d",
    });
    expect(() => splitAfterPull("docker compose up -d")).toThrow("do not pull the image");
    expect(() => splitAfterPull("docker pull image")).toThrow("do not pull the image");
  });

  test("DR-08.2 only the server's image gets the version", () => {
    expect(
      withImageVersion(
        "image: ghcr.io/dbtablesketch/dbtablesketch:beta\nimage: postgres:18",
        "0.1.0-beta.1",
      ),
    ).toBe("image: ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.1\nimage: postgres:18");
    expect(withImageVersion("image: ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.4", "1.0.0")).toBe(
      "image: ghcr.io/dbtablesketch/dbtablesketch:1.0.0",
    );
    expect(() => withImageVersion("image: postgres:18", "0.1.0-beta.1")).toThrow("No image");
  });

  test("DR-08.2 before the first stable release the commands run with the tag beta", () => {
    const pageCommands = readPageCommands(readPage);
    const image = "ghcr.io/dbtablesketch/dbtablesketch";
    const withBeta = withPublishedImage(pageCommands, `${image}:beta`);
    for (const text of [withBeta.sqlite.start, withBeta.sqlite.upgrade, withBeta.composeFile]) {
      expect(text).toContain(`${image}:beta`);
      expect(text).not.toContain(`${image}:latest`);
    }
    expect(withBeta.sqlite.goBack).toBe(pageCommands.sqlite.goBack);
    expect(withPublishedImage(pageCommands, `${image}:latest`)).toEqual(pageCommands);
  });

  test("DR-08.2 the published image is the first that is there, at the old address at last", () => {
    const pullOnly = (publishedImage: string) => (image: string) =>
      image === publishedImage ? null : "error from registry: denied";
    const latestImage = "ghcr.io/dbtablesketch/dbtablesketch:latest";
    const newBeta = "ghcr.io/dbtablesketch/dbtablesketch:beta";
    const oldBeta = "ghcr.io/shibbirweb/dbtablesketch:beta";
    for (const image of [latestImage, newBeta, oldBeta]) {
      expect(findPublishedImage(pullOnly(image))).toBe(image);
    }
    expect(findPublishedImage((image) => (image === latestImage ? "not found" : null))).toBe(
      newBeta,
    );
    expect(() => findPublishedImage(pullOnly("none"))).toThrow("No published image is there");
    expect(() => findPublishedImage(() => "dial tcp: i/o timeout")).toThrow(
      `docker pull ${latestImage} failed: dial tcp: i/o timeout`,
    );
  });

  test("DR-08.2 only an image that does not exist counts as not published", () => {
    expect(isMissingImage("Error response from daemon: manifest unknown")).toBe(true);
    expect(isMissingImage("ghcr.io/dbtablesketch/dbtablesketch:latest: not found")).toBe(true);
    expect(isMissingImage("dial tcp: i/o timeout")).toBe(false);
  });

  test("DR-08.2 a restored server may lack nothing and have nothing more", () => {
    const before = { list: [{ id: "shop", name: "Shop" }] };
    expect(restoreDifferences(before, structuredClone(before))).toEqual([]);
    expect(restoreDifferences(before, { list: [] })).toEqual(["list /shop: gone"]);
    expect(restoreDifferences(before, { list: [{ id: "shop", name: "Changed" }] })).toEqual([
      "list /shop/name: different",
    ]);
    expect(
      restoreDifferences(before, { list: [...before.list, { id: "blog", name: "Blog" }] }),
    ).toEqual(["list /blog: was not there"]);
  });
});
