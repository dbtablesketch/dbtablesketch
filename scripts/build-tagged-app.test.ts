import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import {
  appBuildEnvironment,
  buildTaggedApp,
  type RunCommand,
  taggedAppCacheKeys,
  taggedAppName,
} from "./build-tagged-app";

describe("the name of a tag's built app", () => {
  const environment = appBuildEnvironment("/dbtablesketch", "stable");

  test("WS-04.2 the app is built in static mode under its version's own base path", () => {
    expect(appBuildEnvironment("/dbtablesketch/next", "beta")).toEqual({
      PUBLIC_BASE_PATH: "/dbtablesketch/next/app",
      PUBLIC_APP_MODE: "static",
      PUBLIC_APP_CHANNEL: "beta",
    });
  });

  test("WS-04.2 another commit, base path or channel is another build", () => {
    const names = [
      taggedAppName("a1", environment),
      taggedAppName("b2", environment),
      taggedAppName("a1", appBuildEnvironment("", "stable")),
      taggedAppName("a1", appBuildEnvironment("/dbtablesketch", "beta")),
    ];
    expect(new Set(names).size).toBe(names.length);
    expect(taggedAppName("a1", { ...environment })).toBe(names[0]!);
  });

  test("PG-18.8 the app that removes its service worker is another build", () => {
    const withoutWorker = appBuildEnvironment("/dbtablesketch", "stable", "false");
    expect(withoutWorker).toEqual({ ...environment, PUBLIC_OFFLINE_APP: "false" });
    expect(taggedAppName("a1", withoutWorker)).not.toBe(taggedAppName("a1", environment));
  });

  test("WS-11.1 the app with the IDs of the usage analytics is another build", () => {
    const googleIds = { containerId: "GTM-FIXTURE", measurementId: "G-FIXTURE" };
    const counted = appBuildEnvironment("/dbtablesketch", "stable", "", googleIds);
    expect(counted).toEqual({
      ...environment,
      PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
      PUBLIC_GOOGLE_ANALYTICS_ID: "G-FIXTURE",
    });
    const otherIds = { ...googleIds, measurementId: "G-OTHER" };
    const names = [
      taggedAppName("a1", environment),
      taggedAppName("a1", counted),
      taggedAppName("a1", appBuildEnvironment("/dbtablesketch", "stable", "", otherIds)),
    ];
    expect(new Set(names).size).toBe(names.length);
  });

  test("WS-04.2 a deploy takes only a build with its own token, a pull request any of them", () => {
    const deployKeys = taggedAppCacheKeys("a1", "token");
    const pullRequestKeys = taggedAppCacheKeys("a1", "");
    expect(deployKeys.fallbackKey).toBe("");
    expect(deployKeys.key).not.toBe(pullRequestKeys.key);
    expect(deployKeys.key).not.toContain("token");
    expect(deployKeys.key).toStartWith(pullRequestKeys.fallbackKey);
    expect(taggedAppCacheKeys("a1", "newer").key).not.toBe(deployKeys.key);
  });
});

describe("the build in a tag's checkout", () => {
  const environment = appBuildEnvironment("/base", "stable");
  let temporaryFolder = "";
  let checkoutFolder = "";
  let cacheFolder = "";
  let commands: { command: string; folder: string; environment: Record<string, string> }[] = [];

  /** Does what the real commands leave behind: the binary's folder, and the built app. */
  const runFixtureCommand: RunCommand = (command, workingFolder, commandEnvironment) => {
    const toolsFolder = join(checkoutFolder, "target", "build-tools");
    commands.push({
      command: command.join(" ").replace(toolsFolder, "<tools>"),
      folder: relative(checkoutFolder, workingFolder),
      environment: commandEnvironment,
    });
    if (commandEnvironment.GITHUB_PATH) {
      writeFileSync(commandEnvironment.GITHUB_PATH, "/tools/wasm-bindgen-of-the-tag\n");
    }
    if (command.at(-1) === "build") {
      const builtFolder = join(workingFolder, "build");
      mkdirSync(builtFolder, { recursive: true });
      writeFileSync(join(builtFolder, "index.html"), commandEnvironment.PUBLIC_BASE_PATH ?? "");
    }
  };

  beforeEach(() => {
    commands = [];
    temporaryFolder = realpathSync(mkdtempSync(join(tmpdir(), "build-tagged-app-test-")));
    checkoutFolder = join(temporaryFolder, "checkout");
    cacheFolder = join(temporaryFolder, "cache");
    mkdirSync(checkoutFolder);
    const identity = ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.com"];
    for (const gitArguments of [
      ["init", "--quiet"],
      ["commit", "--quiet", "--no-gpg-sign", "--allow-empty", "-m", "stable"],
    ]) {
      const result = spawnSync("git", [...identity, ...gitArguments], { cwd: checkoutFolder });
      expect(result.status).toBe(0);
    }
  });

  afterEach(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  test("WS-04.2 the app is built with the packages, the Rust and the wasm-bindgen of its tag", () => {
    const appFolder = buildTaggedApp(checkoutFolder, environment, "", runFixtureCommand);
    expect(appFolder).toBe(join(checkoutFolder, "apps", "web", "build"));
    expect(commands.map(({ command, folder }) => [folder, command])).toEqual([
      ["", "bun install --frozen-lockfile"],
      ["", "rustup toolchain install"],
      ["", "bun scripts/ci/install-wasm-bindgen.ts <tools>"],
      ["apps/web", "bun run build:wasm"],
      ["apps/web", "bun run build"],
    ]);
    expect(commands[3]!.environment).toEqual({
      WASM_BINDGEN: "/tools/wasm-bindgen-of-the-tag/wasm-bindgen",
    });
    expect(commands[4]!.environment).toEqual(environment);
  });

  test("WS-04.2 a build that is kept is not made again", () => {
    const firstFolder = buildTaggedApp(checkoutFolder, environment, cacheFolder, runFixtureCommand);
    expect(commands).toHaveLength(5);
    const nextFolder = buildTaggedApp(checkoutFolder, environment, cacheFolder, runFixtureCommand);
    expect(commands).toHaveLength(5);
    expect(nextFolder).toBe(firstFolder);
    expect(readFileSync(join(nextFolder, "index.html"), "utf8")).toBe("/base/app");
    expect(readdirSync(cacheFolder)).toHaveLength(1);
  });

  test("WS-04.2 a build that fails is not kept", () => {
    const failAtTheApp: RunCommand = (command, workingFolder, commandEnvironment) => {
      if (command.at(-1) === "build") {
        throw new Error("the build failed");
      }
      runFixtureCommand(command, workingFolder, commandEnvironment);
    };
    expect(() => buildTaggedApp(checkoutFolder, environment, cacheFolder, failAtTheApp)).toThrow(
      "the build failed",
    );
    expect(existsSync(cacheFolder)).toBe(false);
  });
});
