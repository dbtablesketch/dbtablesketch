import { describe, expect, test } from "bun:test";

import { referencePagesOf } from "../reference/reference-pages";
import { examplePages, examplePath, examplesOverview } from "../examples/example-pages";
import { searchPages } from "../search-pages/search-pages";
import {
  buildLlmsFullText,
  buildLlmsText,
  developmentNotice,
  type LlmsSite,
  withComponentTexts,
  withoutFrontMatter,
} from "./llms-text";

const site: LlmsSite = {
  siteAddress: "https://example.com/dbtablesketch",
  pages: [
    {
      title: "Introduction",
      description: "What DBTableSketch is.",
      url: "https://example.com/dbtablesketch/docs/",
      file: "index.md",
      markdown:
        "---\ntitle: Introduction\ndescription: What DBTableSketch is.\n---\n\nHello. [Start](./getting-started.md#open-the-app).\n",
    },
    {
      title: "Getting started",
      description: "Open the app.",
      url: "https://example.com/dbtablesketch/docs/getting-started/",
      file: "getting-started.md",
      markdown:
        "---\ntitle: Getting started\n---\n\n## Open the app\n\nClick it.\n\n<InstallWithAi />\n",
    },
  ],
  installWithAiPrompt: null,
  shownRelease: null,
  referencePages: [],
};

const prompt = "Install DBTableSketch 0.1.0-beta.1 on this computer.\n\n  $ docker run image\n";

describe("llms.txt", () => {
  test("WS-05.1 llms.txt says what DBTableSketch is and links every docs page with its description", () => {
    const llmsText = buildLlmsText(site);
    expect(llmsText.startsWith("# DBTableSketch\n\n> A self-hostable, open source")).toBe(true);
    expect(llmsText).toContain(developmentNotice(site));
    expect(llmsText).toContain(
      "## Docs\n\n- [Introduction](https://example.com/dbtablesketch/docs/): What DBTableSketch is.\n- [Getting started](https://example.com/dbtablesketch/docs/getting-started/): Open the app.\n",
    );
    expect(llmsText).toContain("[Full docs text](https://example.com/dbtablesketch/llms-full.txt)");
  });

  test("llms.txt begins with plain facts, and names a server only once there is one", () => {
    const factsOf = (llmsText: string) => llmsText.slice(0, llmsText.indexOf("## Docs"));
    const facts = factsOf(buildLlmsText(site));
    for (const fact of [
      "ERD",
      "free for everyone",
      "MySQL, MariaDB, PostgreSQL",
      "What it does not do",
    ]) {
      expect(facts).toContain(fact);
    }
    expect(facts).not.toContain("server of one's own");
    const shownRelease = { version: "1.0.0", channel: "stable" } as const;
    expect(factsOf(buildLlmsText({ ...site, shownRelease }))).toContain("server of one's own");
  });

  test("every address in both files is whole", () => {
    for (const text of [buildLlmsText(site), buildLlmsFullText(site)]) {
      expect(text).not.toMatch(/\]\((?!https:\/\/)/);
      expect(text).not.toMatch(/(?:^|\s)\/[a-z]/);
    }
    expect(buildLlmsFullText(site)).toContain(
      "[Start](https://example.com/dbtablesketch/docs/getting-started/#open-the-app)",
    );
  });

  test("llms.txt links every search page with its description", () => {
    for (const { name, path, description } of searchPages) {
      expect(buildLlmsText(site)).toContain(
        `- [${name}](https://example.com/dbtablesketch${path}): ${description}\n`,
      );
    }
  });

  test("llms.txt links the examples and the page that lists them", () => {
    const llmsText = buildLlmsText(site);
    for (const path of [examplesOverview.path, ...examplePages.map(({ id }) => examplePath(id))]) {
      expect(llmsText).toContain(`](https://example.com/dbtablesketch${path}): `);
    }
  });

  test("AL-02.3 llms.txt links the file for agents and the patch contract", () => {
    const llmsText = buildLlmsText(site);
    expect(llmsText).toContain("](https://example.com/dbtablesketch/agents.md): ");
    expect(llmsText).toContain("](https://example.com/dbtablesketch/schema-patch-contract.json): ");
  });

  test("AL-02.3 WS-08.3 llms.txt links each reference page while the site has it", () => {
    const textWith = (openApiText: string | null, mcpToolsText: string | null) =>
      buildLlmsText({
        ...site,
        referencePages: referencePagesOf({ version: "0.5.0", openApiText, mcpToolsText }),
      });
    expect(textWith("{}", "{}")).toContain(
      "- [REST API](https://example.com/dbtablesketch/api/): ",
    );
    expect(textWith("{}", "{}")).toContain(
      "- [MCP server](https://example.com/dbtablesketch/mcp/): ",
    );
    expect(textWith(null, "{}")).not.toMatch(/\bapi\b/i);
    expect(textWith("{}", null)).not.toMatch(/\bmcp\b/i);
    expect(textWith(null, null)).toBe(buildLlmsText(site));
    expect(buildLlmsText(site)).not.toMatch(/\b(api|mcp)\b/i);
  });

  test("WS-05.1 llms-full.txt holds every page's full text in order, without front matter", () => {
    const fullText = buildLlmsFullText(site);
    const introductionAt = fullText.indexOf(
      "# Introduction\n\nSource: https://example.com/dbtablesketch/docs/\n",
    );
    const gettingStartedAt = fullText.indexOf("# Getting started\n");
    expect(introductionAt).toBeGreaterThan(0);
    expect(gettingStartedAt).toBeGreaterThan(introductionAt);
    expect(fullText).toContain("Hello.");
    expect(fullText).toContain("## Open the app\n\nClick it.");
    expect(fullText).not.toContain("title: Getting started");
  });

  test("front matter is removed only at the start", () => {
    expect(withoutFrontMatter("---\ntitle: A\n---\n\nText\n\n---\n")).toBe("Text\n\n---\n");
    expect(withoutFrontMatter("No front matter")).toBe("No front matter");
  });

  test("WS-05.2 llms-full.txt has the Install with AI prompt under its heading where a page places it", () => {
    const fullText = buildLlmsFullText({ ...site, installWithAiPrompt: prompt });
    expect(fullText).toContain(
      "Click it.\n\n## Install with AI\n\n```text\nInstall DBTableSketch 0.1.0-beta.1 on this computer.\n\n  $ docker run image\n```\n",
    );
    expect(fullText).not.toContain("<InstallWithAi");
  });

  test("WS-05.2 without a shown release the tag disappears from llms-full.txt", () => {
    const fullText = buildLlmsFullText(site);
    expect(fullText).not.toContain("InstallWithAi");
    expect(fullText).not.toContain("Install with AI");
    expect(fullText).toContain("## Open the app\n\nClick it.\n");
    expect(withComponentTexts("A\n\n<InstallWithAi />\n\nB\n", null)).toBe("A\n\nB\n");
  });

  test("WS-07.9 without a shown release the notice says there is no release yet", () => {
    const notice = developmentNotice(site);
    expect(notice).toContain("There is no release yet");
    expect(notice).not.toContain("/download/");
    expect(buildLlmsText(site)).toContain(notice);
    expect(buildLlmsFullText(site)).toContain(notice);
  });

  test("WS-07.9 with a shown release the notice names it and the Download page", () => {
    const siteWithRelease: LlmsSite = {
      ...site,
      shownRelease: { version: "0.1.0-beta.1", channel: "beta" },
    };
    const notice = developmentNotice(siteWithRelease);
    expect(notice).toContain("DBTableSketch 0.1.0-beta.1 (beta)");
    expect(notice).toContain("https://example.com/dbtablesketch/download/");
    expect(notice).not.toContain("There is no release yet");
    expect(buildLlmsText(siteWithRelease)).toContain(notice);
    expect(buildLlmsFullText(siteWithRelease)).toContain(notice);
    expect(
      developmentNotice({
        siteAddress: "https://example.com",
        shownRelease: { version: "1.0.0", channel: "stable" },
      }),
    ).toContain(
      "DBTableSketch 1.0.0 (stable): run it with Docker or download it from https://example.com/download/.",
    );
  });
});
