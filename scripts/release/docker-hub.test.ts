// The copy of the released images to Docker Hub (SV-02.10) and the workflow that runs it.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { copyMissingTags, dockerHubImageName, newestReleaseNames } from "./docker-hub";
import { dockerTags, imageName, imageNameBeforeMove } from "./docker-tags";

/** Two registries in memory; `copied` lists the references written. */
function registriesWith(digests: Record<string, string>) {
  const stored = new Map(Object.entries(digests));
  const copied: string[] = [];
  return {
    copied,
    readDigest: (reference: string) => stored.get(reference) ?? null,
    copyImage: (source: string, target: string) => {
      stored.set(target, stored.get(source)!);
      copied.push(target);
    },
  };
}

const betaImages = {
  [`${imageName}:beta`]: "sha256:new",
  [`${imageName}:0.2.0-beta.3`]: "sha256:new",
};

describe("the newest releases", () => {
  test("SV-02.10 the newest beta and the newest stable are taken, by version and not by order", () => {
    const releases = ["v1.0.0", "v1.1.0-beta.2", "v0.9.0", "v1.1.0-beta.10"].map((tagName) => ({
      tag_name: tagName,
      draft: false,
    }));
    expect(newestReleaseNames(releases)).toEqual(["1.1.0-beta.10", "1.0.0"]);
  });

  test("SV-02.10 a draft is no release, and one channel alone is enough", () => {
    expect(
      newestReleaseNames([
        { tag_name: "v1.0.0", draft: true },
        { tag_name: "v0.1.0-beta.4", draft: false },
      ]),
    ).toEqual(["0.1.0-beta.4"]);
  });
});

describe("the copy to Docker Hub", () => {
  test("SV-02.10 every tag that is missing or different is copied", () => {
    const registries = registriesWith({
      ...betaImages,
      [`${dockerHubImageName}:beta`]: "sha256:old",
    });
    expect(copyMissingTags(["0.2.0-beta.3"], registries.readDigest, registries.copyImage)).toEqual([
      "beta",
      "0.2.0-beta.3",
    ]);
    expect(registries.copied).toEqual([
      `${dockerHubImageName}:beta`,
      `${dockerHubImageName}:0.2.0-beta.3`,
    ]);
  });

  test("SV-02.10 the newest beta comes from the old address until a release is made after the move", () => {
    const registries = registriesWith({
      [`${imageNameBeforeMove}:beta`]: "sha256:old-address",
      [`${imageNameBeforeMove}:0.1.0-beta.5`]: "sha256:old-address",
      ...Object.fromEntries(
        dockerTags("1.0.0").map((tag) => [`${imageName}:${tag}`, "sha256:new-address"]),
      ),
    });
    expect(
      copyMissingTags(["0.1.0-beta.5", "1.0.0"], registries.readDigest, registries.copyImage),
    ).toEqual(["beta", "0.1.0-beta.5", ...dockerTags("1.0.0")]);
    expect(registries.readDigest(`${dockerHubImageName}:beta`)).toBe("sha256:old-address");
    expect(registries.readDigest(`${dockerHubImageName}:latest`)).toBe("sha256:new-address");
  });

  test("SV-02.10 a second run copies nothing", () => {
    const registries = registriesWith(betaImages);
    copyMissingTags(["0.2.0-beta.3"], registries.readDigest, registries.copyImage);
    expect(copyMissingTags(["0.2.0-beta.3"], registries.readDigest, registries.copyImage)).toEqual(
      [],
    );
  });

  test("SV-02.10 a release without its image, and a copy that differs, are errors", () => {
    const empty = registriesWith({});
    expect(() => copyMissingTags(["0.2.0-beta.3"], empty.readDigest, empty.copyImage)).toThrow(
      `${imageName}:beta cannot be read`,
    );
    const registries = registriesWith(betaImages);
    expect(() => copyMissingTags(["0.2.0-beta.3"], registries.readDigest, () => {})).toThrow(
      `${dockerHubImageName}:beta is missing after the copy`,
    );
  });
});

describe("docker-hub.yml", () => {
  type Step = { if?: string; uses?: string; run?: string; with?: Record<string, string> };
  const text = readFileSync(
    join(import.meta.dir, "..", "..", ".github", "workflows", "docker-hub.yml"),
    "utf8",
  );
  const workflow = Bun.YAML.parse(text) as {
    on: Record<string, unknown>;
    permissions: object;
    jobs: { copy: { permissions: object; steps: Step[] } };
  };
  const { steps } = workflow.jobs.copy;

  test("SV-02.10 it follows the publish workflows or a run by hand, never a pull request", () => {
    expect(workflow.on).toEqual({
      workflow_run: { workflows: ["Publish beta", "Publish stable"], types: ["completed"] },
      workflow_dispatch: null,
    });
    expect(workflow.permissions).toEqual({});
    expect(workflow.jobs.copy.permissions).toEqual({ contents: "read" });
  });

  test("SV-02.10 the token goes to the login alone, and without an account nothing else runs", () => {
    const logins = steps.filter((step) => step.uses?.startsWith("docker/login-action@"));
    expect(logins.map((step) => step.with)).toEqual([
      {
        username: "${{ secrets.DOCKERHUB_USERNAME }}",
        password: "${{ secrets.DOCKERHUB_TOKEN }}",
      },
    ]);
    expect(text.match(/\$\{\{ secrets\.DOCKERHUB_TOKEN \}\}/g)).toHaveLength(1);
    for (const step of steps.slice(1)) {
      expect(step.if).toBe("steps.account.outputs.is_set == 'true'");
    }
    expect(steps.at(-1)?.run).toBe("bun scripts/release/docker-hub.ts");
  });
});

// The text of the Docker Hub page is pasted there by hand, so it is held to what the image and the
// docs say here, where a change of either is made.
describe("the Docker Hub page", () => {
  const readText = (...path: string[]) =>
    readFileSync(join(import.meta.dir, "..", "..", ...path), "utf8");
  const overview = readText(".github", "docker-hub-overview.md");
  const dockerfile = readText("Dockerfile");

  test("SV-02.10 it fits on the page, and every link works outside the repository", () => {
    expect(overview.length).toBeLessThan(25_000);
    const addresses = [...overview.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]!);
    expect(addresses.length).toBeGreaterThan(5);
    for (const address of addresses) {
      expect(address).toMatch(/^https:\/\//);
    }
  });

  test("SV-02.10 its commands take the image from Docker Hub, by a tag that a release gives", () => {
    const shortName = dockerHubImageName.replace("docker.io/", "");
    const usedImages = [...overview.matchAll(/(?<![\w./])shibbirweb\/dbtablesketch:([\w.-]+)/g)];
    expect(usedImages.length).toBe(2);
    const givenTags = [...dockerTags("1.2.3"), ...dockerTags("1.2.3-beta.4")];
    for (const [reference, tag] of usedImages) {
      expect(reference).toBe(`${shortName}:${tag}`);
      expect(givenTags).toContain(tag!);
    }
  });

  test("SV-02.10 its settings, port, folder and user are the image's own", () => {
    const settings = readText("docs", "wiki", "self-hosting", "configuration.md");
    const namedSettings = new Set(overview.match(/DBTABLESKETCH_[A-Z_]+[A-Z]/g));
    expect(namedSettings.size).toBe(5);
    for (const setting of namedSettings) {
      expect(settings).toContain(`| \`${setting}\` |`);
    }
    expect(dockerfile).toContain("EXPOSE 8080");
    expect(overview).toContain("-p 8080:8080 -v dbtablesketch-data:/data");
    expect(dockerfile).toContain("VOLUME /data");
    expect(dockerfile).toContain("USER 65532:65532");
    expect(overview).toContain("`65532`");
  });
});
