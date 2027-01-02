// The page of the diagram's PDF looks like the PNG of the same diagram and style but for its fonts
// (EX-15.2): the online shop with its groups and notes, a collapsed table, a locked one and line
// labels, exported both ways from the real editor and compared as pictures. CI keeps the pictures
// for a day, for a person to look at.
import { expect, test, type Page } from "@playwright/test";

import { openDiagramFile } from "./canvas-diagrams";
import { parityPageOptions, readFixture, type Theme } from "./design-parity-pages";
import { comparePictures, drawPdfPage, keepPicture } from "./diagram-pdf-pictures";
import { downloadBytes, openExportWithFormat, pixelSizeOf } from "./export-images-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

type Look = {
  name: string;
  theme: Theme;
  style: "Online docs" | "Print";
  relationshipStyle: "crows_foot" | "labels";
  hasDots: boolean;
};

const looks: Look[] = [
  {
    name: "Online docs in the light theme",
    theme: "light",
    style: "Online docs",
    relationshipStyle: "crows_foot",
    hasDots: false,
  },
  {
    name: "Online docs in the dark theme",
    theme: "dark",
    style: "Online docs",
    relationshipStyle: "crows_foot",
    hasDots: false,
  },
  {
    name: "Online docs with dots in the dark theme",
    theme: "dark",
    style: "Online docs",
    relationshipStyle: "labels",
    hasDots: true,
  },
  {
    name: "Print",
    theme: "dark",
    style: "Print",
    relationshipStyle: "labels",
    hasDots: false,
  },
];

/** CI measured 0.0029% to 0.0045%: pixels of rounded corners and of the key icon. */
const differentShareLimit = 0.00007;
/** CI measured 6.2 to 6.3 levels: the fonts' letters are not equally heavy. */
const textColorDifferenceLimit = 8;

type ShownDiagram = {
  id: string;
  settings: { relationship_style: Look["relationshipStyle"] };
  layout: { tables: Record<string, { collapsed: boolean; locked: boolean }> };
};

/** Opens the online shop with the look's line ends, line labels on, a table collapsed and one locked. */
async function openShop(page: Page, { theme, relationshipStyle, hasDots }: Look): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  const diagram = JSON.parse(readFixture("online-shop").text) as ShownDiagram;
  diagram.settings.relationship_style = relationshipStyle;
  diagram.layout.tables["suppliers"]!.collapsed = true;
  diagram.layout.tables["orders"]!.locked = true;
  await openDiagramFile(page, { id: diagram.id, text: JSON.stringify(diagram) }, "online-shop");
  for (const choice of ["Kind (1:1, N:1)", ...(hasDots ? ["Dots"] : [])]) {
    await page.getByRole("button", { name: "More canvas options" }).click();
    const item = page.getByRole("menuitemradio", { name: choice });
    await item.click();
    await expect(item).toBeHidden();
  }
}

/** The diagram in a format of the export dialog, with these of its options chosen. */
async function exportAs(page: Page, formatLabel: string, choices: string[]): Promise<Buffer> {
  const dialog = await openExportWithFormat(page, formatLabel);
  for (const choice of choices) {
    await dialog.getByText(choice, { exact: true }).click();
  }
  return downloadBytes(page, dialog);
}

for (const look of looks) {
  test(`EX-15.2 the PDF looks like the PNG, ${look.name}`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    await openShop(page, look);
    const png = await exportAs(page, "PNG", ["Large (2x)", look.style]);
    const svg = await exportAs(page, "SVG", [look.style]);
    const pdf = await exportAs(page, "PDF", [look.style, "Fit to diagram"]);

    const { width } = await pixelSizeOf(page, png, "image/png");
    const drawn = await drawPdfPage(browser, pdf, width, svg.toString("utf8"));
    expect(drawn.svgTextLines.length).toBeGreaterThan(80);
    expect(drawn.pdfTexts.length).toBeGreaterThan(80);
    const comparison = comparePictures(png, drawn.picture, {
      compared: drawn.svgTextLines,
      covered: drawn.pdfTexts,
    });

    const pictureName = `diagram-pdf-${look.name.toLowerCase().replaceAll(" ", "-")}`;
    keepPicture(`${pictureName}-png`, png);
    keepPicture(`${pictureName}-pdf`, drawn.picture);
    keepPicture(`${pictureName}-difference`, comparison.difference);
    const line = `${look.name}: ${(comparison.differentShare * 100).toFixed(4)}% of the pixels differ, ${(comparison.comparedShare * 100).toFixed(1)}% compared; texts by ${comparison.largestTextColorDifference.toFixed(1)} levels at most`;
    console.log(line);
    // Most of the picture is compared, not covered as text.
    expect(comparison.comparedShare, line).toBeGreaterThan(0.75);
    expect(comparison.differentShare, line).toBeLessThanOrEqual(differentShareLimit);
    expect(comparison.largestTextColorDifference, line).toBeLessThanOrEqual(
      textColorDifferenceLimit,
    );
  });
}

// Compared with nothing: an A4 page is for a person to look at, with small letters and dark colors.
for (const theme of ["light", "dark"] as const) {
  test(`a picture of the A4 page in the ${theme} theme`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    const look = looks.find((candidate) => candidate.theme === theme)!;
    await openShop(page, look);
    const pdf = await exportAs(page, "PDF", ["Online docs", "A4"]);
    // An A4 page on its side at 200 pixels to an inch.
    const { picture, pdfTexts } = await drawPdfPage(browser, pdf, 2339);
    expect(pdfTexts.length).toBeGreaterThan(80);
    keepPicture(`diagram-pdf-a4-${theme}`, picture);
  });
}
