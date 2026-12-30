// The reference pages (WS-08) on the fixture build `with-reference`, whose release carries the
// server's own descriptions. The pages are compared with the files themselves, read here again.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import {
  agentPrograms,
  agentSetupText,
} from "../../../packages/core-protocol/src/agent-setup/agent-setup-texts";
import {
  httpMethods,
  isJsonObject,
  type JsonObject,
  objectIn,
  resolveReference,
} from "../../../scripts/ci/openapi-description";
import { exampleServerAddress } from "../../lib/reference/example-server";
import { basePath } from "../../playwright.config";
import { placesThatCanLink, placesThatLink } from "./reference-links";
import { crawlSite, expectEveryDocsPageVisited, siteStartPaths } from "./site-crawl";

const serverFolder = join(import.meta.dirname, "..", "..", "..", "crates", "dbtablesketch-server");

function readDescription(...path: string[]): JsonObject {
  return JSON.parse(readFileSync(join(serverFolder, ...path), "utf8")) as JsonObject;
}

const openApi = readDescription("openapi", "v1.json");
const toolsFile = readDescription("mcp", "tools.json") as {
  tools: {
    name: string;
    title: string;
    description: string;
    scope: string;
    inputSchema: JsonObject;
    errorCodes: string[];
  }[];
};

type ShownRoute = {
  method: string;
  path: string;
  scope: string | null;
  parameters: string[];
  requestFields: string[];
  answers: { status: string; errorCodes: string[] }[];
};

function fieldNamesOf(value: unknown): string[] {
  return Object.keys(objectIn(resolveReference(openApi, value), "properties"));
}

function contentsOf(value: unknown): JsonObject[] {
  const contents = objectIn(resolveReference(openApi, value), "content");
  return Object.values(contents).filter(isJsonObject);
}

function errorCodesOf(answer: unknown): string[] {
  return contentsOf(answer).flatMap((content) => {
    const answerFields = objectIn(resolveReference(openApi, content.schema), "properties");
    const errorFields = objectIn(resolveReference(openApi, answerFields.error), "properties");
    const codes = objectIn(errorFields, "code").enum;
    return Array.isArray(codes) ? codes.map(String) : [];
  });
}

function routesOfFile(): ShownRoute[] {
  return Object.entries(objectIn(openApi, "paths")).flatMap(([path, pathItem]) =>
    Object.entries(pathItem as JsonObject)
      .filter(([method]) => httpMethods.some((httpMethod) => httpMethod === method))
      .map(([method, value]) => {
        const operation = value as JsonObject;
        const scopes = (operation.security as Record<string, string[]>[]).flatMap((requirement) =>
          Object.values(requirement).flat(),
        );
        return {
          method: method.toUpperCase(),
          path,
          scope: scopes[0] ?? null,
          parameters: ((operation.parameters ?? []) as unknown[]).map((parameter) =>
            String(resolveReference(openApi, parameter).name),
          ),
          requestFields: contentsOf(operation.requestBody).flatMap((content) =>
            fieldNamesOf(content.schema),
          ),
          answers: Object.entries(objectIn(operation, "responses")).map(([status, answer]) => ({
            status,
            errorCodes: errorCodesOf(answer),
          })),
        };
      }),
  );
}

function routesOfPage(page: Page): Promise<ShownRoute[]> {
  return page.getByTestId("route").evaluateAll((sections) =>
    sections.map((section) => {
      const textOf = (testId: string) =>
        section.querySelector(`[data-testid=${testId}]`)?.textContent ?? null;
      const fieldNames = (selector: string) =>
        [...section.querySelectorAll(selector)].map(
          (field) => field.getAttribute("data-field") ?? "",
        );
      return {
        method: textOf("method") ?? "",
        path: textOf("path") ?? "",
        scope: textOf("scope"),
        parameters: fieldNames("[data-testid=parameters] > [data-field]"),
        requestFields: fieldNames("[data-testid=request] > dl > [data-field]"),
        answers: [...section.querySelectorAll("[data-testid=answer]")].map((answer) => ({
          status: answer.getAttribute("data-status") ?? "",
          errorCodes: [...answer.querySelectorAll("[data-testid=error-codes] code")].map(
            (code) => code.textContent ?? "",
          ),
        })),
      };
    }),
  );
}

/** Every paragraph of every description in a part of the file, without its marks. */
function descriptionParagraphs(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(descriptionParagraphs);
  }
  if (!isJsonObject(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([name, child]) => {
    if (name === "example" || name === "examples") {
      return [];
    }
    return name === "description" && typeof child === "string"
      ? child.split("\n\n").map((paragraph) => paragraph.replaceAll("`", "").replaceAll("**", ""))
      : descriptionParagraphs(child);
  });
}

async function mainText(page: Page): Promise<string> {
  return (await page.locator("main").textContent()) ?? "";
}

test("WS-08.2 /api/ has every route of the file and no other", async ({ page }) => {
  await page.goto(`${basePath}/api/`);
  expect(await routesOfPage(page)).toEqual(routesOfFile());
});

test("WS-08.2 /api/ has every description of the file", async ({ page }) => {
  await page.goto(`${basePath}/api/`);
  const text = await mainText(page);
  const { info, paths, components } = openApi;
  const missing = descriptionParagraphs([info, paths, components]).filter(
    (paragraph) => !text.includes(paragraph),
  );
  expect(missing).toEqual([]);
  await expect(page.getByTestId("reference-header")).toContainText(
    String(objectIn(openApi, "info").summary),
  );
});

for (const path of ["/api/", "/mcp/"]) {
  test(`WS-08.2 WS-08.7 every link to a place on ${path} leads to it`, async ({ page }) => {
    await page.goto(`${basePath}${path}`);
    const brokenLinks = await page
      .locator("main a[href^='#']")
      .evaluateAll((links) =>
        links
          .map((link) => link.getAttribute("href") ?? "")
          .filter((href) => document.getElementById(href.slice(1)) === null),
      );
    expect(brokenLinks).toEqual([]);
  });
}

test("WS-08.2 /mcp/ has every tool of the file, in its order, and no other", async ({ page }) => {
  await page.goto(`${basePath}/mcp/`);
  const shownTools = await page.getByTestId("tool").evaluateAll((sections) =>
    sections.map((section) => ({
      name: section.querySelector("[data-testid=tool-name]")?.textContent,
      title: section.querySelector("h3")?.textContent,
      scope: section.querySelector("[data-testid=scope]")?.textContent,
      arguments: [...section.querySelectorAll("[data-testid=arguments] > [data-field]")].map(
        (field) => field.getAttribute("data-field"),
      ),
      errorCodes: [...section.querySelectorAll("[data-testid=error-codes] code")].map(
        (code) => code.textContent,
      ),
    })),
  );
  expect(shownTools).toEqual(
    toolsFile.tools.map(({ name, title, scope, inputSchema, errorCodes }) => ({
      name,
      title,
      scope,
      arguments: Object.keys(objectIn(inputSchema, "properties")),
      errorCodes,
    })),
  );
  const text = await mainText(page);
  expect(
    descriptionParagraphs(toolsFile.tools).filter((paragraph) => !text.includes(paragraph)),
  ).toEqual([]);
});

for (const { path, subject } of [
  { path: "/api/", subject: "The API runs on your own server" },
  { path: "/mcp/", subject: "The MCP server runs on your own server" },
]) {
  test(`WS-08.4 WS-08.7 ${path} names its release and one's own server, and sends nothing`, async ({
    page,
  }) => {
    const sentRequests: string[] = [];
    page.on("request", (request) => {
      // Next asks the site itself with HEAD whether the pages of its links are there.
      const isReading = ["GET", "HEAD"].includes(request.method());
      if (!isReading || new URL(request.url()).hostname !== "127.0.0.1") {
        sentRequests.push(`${request.method()} ${request.url()}`);
      }
    });
    await page.goto(`${basePath}${path}`);
    const header = page.getByTestId("reference-header");
    await expect(header.getByTestId("version")).toHaveText("0.1.0-beta.1");
    await expect(header).toContainText(subject);
    await expect(page.locator("form, input, textarea, select")).toHaveCount(0);

    const examples = await page.locator("pre").allTextContents();
    const addresses = examples.flatMap((example) => example.match(/https?:\/\/[^/"'\s]+/g) ?? []);
    expect(new Set(addresses)).toEqual(new Set([exampleServerAddress]));
    expect(await mainText(page)).not.toContain("dbts_pat_");
    expect(sentRequests).toEqual([]);
  });

  test(`WS-08.2 ${path} fits a phone, and a wide example scrolls in its own box`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${basePath}${path}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}

test("WS-08.5 /mcp/ has the app's setup texts with the example address", async ({ page }) => {
  await page.goto(`${basePath}/mcp/`);
  const shownTexts = await page.getByTestId("agent-setup").evaluateAll((sections) =>
    sections.map((section) => ({
      program: section.getAttribute("data-program"),
      programName: section.querySelector("h3")?.textContent,
      files: [...section.querySelectorAll("dd")].map((file) => file.textContent),
      content: section.querySelector("[data-testid=agent-setup-text]")?.textContent,
    })),
  );
  expect(shownTexts).toEqual(
    agentPrograms.map((program) => {
      const setupText = agentSetupText(program, exampleServerAddress);
      return {
        program,
        programName: setupText.programName,
        files: [setupText.projectFile, setupText.personalFile].filter((file) => file !== null),
        content: setupText.content,
      };
    }),
  );
});

test("WS-08.7 every route and tool has a heading with a link to it", async ({ page }) => {
  for (const { path, sectionTestId, sectionIds } of [
    {
      path: "/api/",
      sectionTestId: "route",
      sectionIds: Object.values(objectIn(openApi, "paths")).flatMap((pathItem) =>
        Object.entries(pathItem as JsonObject)
          .filter(([method]) => httpMethods.some((httpMethod) => httpMethod === method))
          .map(([, operation]) => String((operation as JsonObject).operationId)),
      ),
    },
    {
      path: "/mcp/",
      sectionTestId: "tool",
      sectionIds: toolsFile.tools.map((tool) => tool.name),
    },
  ]) {
    await page.goto(`${basePath}${path}`);
    const headings = await page
      .getByTestId(sectionTestId)
      .locator("h3")
      .evaluateAll((elements) =>
        elements.map((heading) => ({
          id: heading.id,
          link: heading.querySelector("a")?.getAttribute("href"),
        })),
      );
    expect(headings).toEqual(sectionIds.map((id) => ({ id, link: `#${id}` })));

    const lastId = sectionIds.at(-1) ?? "";
    await page.locator(`h3#${lastId} a`).click();
    await expect(page).toHaveURL(new RegExp(`${path}#${lastId}$`));
    await expect(page.locator(`h3#${lastId}`)).toBeInViewport();
  }
});

for (const path of ["/api/", "/mcp/"]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`WS-08.7 axe finds no accessibility violations on ${path} in ${colorScheme}`, async ({
      page,
    }) => {
      // The page of the API is long, and axe reads all of it.
      test.setTimeout(180_000);
      await page.emulateMedia({ colorScheme });
      await page.goto(`${basePath}${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // The same WCAG 2.1 A and AA rules as the site's WS-10.2 tests (site.spec.ts).
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        results.violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.slice(0, 5).map((node) => node.target),
        })),
      ).toEqual([]);
    });
  }
}

test("WS-08.3 the footer, the docs, the sitemap and both files for agents link the pages", async ({
  request,
}) => {
  expect(await placesThatLink(request, "/api/")).toEqual(placesThatCanLink());
  expect(await placesThatLink(request, "/mcp/")).toEqual(placesThatCanLink());
});

test("WS-08.3 the footer and the docs' sidebar lead to the pages", async ({ page }) => {
  await page.goto(`${basePath}/`);
  await page
    .getByRole("navigation", { name: "Footer" })
    .getByRole("link", { name: "REST API" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "REST API" })).toBeVisible();

  await page.goto(`${basePath}/docs/`);
  await page.locator("#nd-sidebar").getByRole("link", { name: "MCP server" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "MCP server" })).toBeVisible();
});

test("AL-02.2 AL-02.3 /agents.md has both parts, and every address of the site in it answers", async ({
  request,
}) => {
  const agentsText = await (await request.get(`${basePath}/agents.md`)).text();
  expect(agentsText.length).toBeLessThanOrEqual(10_000);
  expect(agentsText).toContain("## The REST API of a server");
  expect(agentsText).toContain("## The MCP server");
  const paths = [...agentsText.matchAll(/<(https:\/\/[^>]+)>/g)]
    .map(([, address = ""]) => new URL(address))
    .filter(({ hostname }) => hostname !== "github.com" && hostname !== "your-server.example")
    .map(({ pathname }) => pathname)
    // This build has no app.
    .filter((pathname) => !pathname.startsWith(`${basePath}/app/`));
  expect(paths).toEqual(expect.arrayContaining([`${basePath}/api/`, `${basePath}/mcp/`]));
  for (const path of paths) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test("WS-08.7 AL-02.3 the WS-10.1 link check covers both pages, reached from /llms.txt", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const visited = await crawlSite(page, request, { startPaths: siteStartPaths(), hasApp: false });
  expect([...visited]).toEqual(
    expect.arrayContaining([
      `${basePath}/api/`,
      `${basePath}/mcp/`,
      `${basePath}/agents.md`,
      `${basePath}/schema-patch-contract.json`,
    ]),
  );
  expectEveryDocsPageVisited(visited);
});
