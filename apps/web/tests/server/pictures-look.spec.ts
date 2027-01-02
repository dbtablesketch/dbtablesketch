// The thumbnail and the share image look as they did before they were drawn in steps (PF-04.2): each is
// compared with the whole diagram drawn at once from the exported SVG, at the picture's size and in its
// format, on the online shop and on a diagram with groups, notes, enums and hand-shaped lines.
import { readFileSync } from "node:fs";

import { setUpThroughApi } from "./account-steps";
import { onlineShopText, renameDiagram } from "./diagram-steps";
import {
  countDifferentPixels,
  exportedSvg,
  recordSentPictures,
  revisionsOf,
  shareImageKind,
  storedPicture,
  thumbnailKind,
} from "./picture-steps";
import { expect, test } from "./server-fixture";
import { setVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** The blog, which has groups, notes and hand-shaped lines, with the status of a post as an enum. */
function blogWithEnumText(): string {
  const blog = JSON.parse(
    readFileSync(new URL("../design-parity/fixtures/blog.dbts.json", import.meta.url), "utf8"),
  );
  blog.schema.enums.push({
    id: "post_status",
    schema_id: null,
    name: "post_status",
    values: ["draft", "published"].map((name) => ({ name, comment: "" })),
    comment: "",
  });
  const posts = blog.schema.tables.find((table: { id: string }) => table.id === "posts");
  const status = posts.columns.find((column: { name: string }) => column.name === "status");
  status.type = { enum_id: "post_status", array_dims: 0 };
  return JSON.stringify(blog);
}

const samples = [
  { name: "the online shop", text: onlineShopText },
  { name: "a blog with groups, notes, enums and hand-shaped lines", text: blogWithEnumText() },
];

for (const { name, text } of samples) {
  test(`PF-04.2 DM-01.6 SH-04.2 both pictures of ${name} look as when drawn at once, in their size and format`, async ({
    page,
  }, testInfo) => {
    const { id } = JSON.parse(text) as { id: string };
    await setUpThroughApi(page.request);
    const created = await page.request.post("/api/diagrams", {
      data: text,
      headers: { "Content-Type": "application/json" },
    });
    expect(created.status()).toBe(201);
    const shareId = await setVisibility(page.request, "public", id);
    const sent = recordSentPictures(page, id);
    await page.goto(`/d/${id}`);
    await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);

    // The name is in neither picture.
    await renameDiagram(page, "Renamed");
    await expect.poll(() => revisionsOf(sent, "thumbnail")).toHaveLength(1);
    await expect.poll(() => revisionsOf(sent, "share-image")).toHaveLength(1);
    expect(sent.find((picture) => picture.name === "thumbnail")!.contentType).toBe("image/webp");
    expect(sent.find((picture) => picture.name === "share-image")!.contentType).toBe("image/png");

    const svgText = await exportedSvg(page);
    const pictures = [
      { label: "thumbnail", address: `/api/diagrams/${id}/thumbnail`, kind: thumbnailKind },
      { label: "share-image", address: `/api/shared/${shareId}/image.png`, kind: shareImageKind },
    ];
    for (const { label, address, kind } of pictures) {
      const stored = await storedPicture(page.request, address);
      const different = await countDifferentPixels(page, testInfo, label, {
        stored,
        svgText,
        kind,
      });
      expect.soft(different, `${label}: pixels that differ`).toBe(0);
    }
  });
}
