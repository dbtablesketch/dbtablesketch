// Shared steps for the server dashboard's tests (DM-01, DM-10, DM-11): diagrams built in the test
// and stored through the API, and the dashboard's cards found on the page.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import type { APIRequestContext, Page } from "@playwright/test";

import { expect } from "./server-fixture";

export const emptyDocument = JSON.parse(
  readFileSync(
    new URL("../../../../packages/file-format/fixtures/valid/empty.dbts.json", import.meta.url),
    "utf8",
  ),
) as Record<string, unknown>;

/** A 1 by 1 pixel lossless WebP image, small enough to build in the test. */
export const tinyWebpImage = Buffer.from(
  "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==",
  "base64",
);

export type DiagramFields = {
  name: string;
  description?: string;
  dialect?: string;
  tableCount?: number;
};

/** A table with one id column, placed in a row by its position. */
export function tableAt(position: number) {
  return {
    id: randomUUID(),
    schema_id: null,
    name: `table_${position + 1}`,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: [
      {
        id: randomUUID(),
        name: "id",
        type: { name: "bigint", params: [], array_dims: 0 },
        nullable: false,
        primary_key: true,
        unique: false,
        auto_increment: true,
        identity: null,
        unsigned: false,
        default: null,
        checks: [],
        comment: "",
      },
    ],
    indexes: [],
    checks: [],
    records: null,
  };
}

/** A diagram document with a new id, the given fields and that many tables. */
export function diagramDocument(fields: DiagramFields): { id: string; text: string } {
  const tables = Array.from({ length: fields.tableCount ?? 0 }, (_, position) => tableAt(position));
  const tableLayouts = Object.fromEntries(
    tables.map((table, position) => [
      table.id,
      { x: position * 300, y: 0, width: 240, collapsed: false, locked: false },
    ]),
  );
  const id = randomUUID();
  const document = {
    ...emptyDocument,
    id,
    name: fields.name,
    description: fields.description ?? "",
    dialect: fields.dialect ?? "mysql",
    schema: { ...(emptyDocument.schema as object), tables },
    layout: { ...(emptyDocument.layout as object), tables: tableLayouts },
  };
  return { id, text: JSON.stringify(document) };
}

/** Stores a diagram for the user signed in on `request`, or in a team, and returns its id. */
export async function storeDiagram(
  request: APIRequestContext,
  fields: DiagramFields,
  teamId?: string,
): Promise<string> {
  const { id, text } = diagramDocument(fields);
  const place = teamId === undefined ? "" : `?team_id=${teamId}`;
  const created = await request.post(`/api/diagrams${place}`, {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  return id;
}

/** Makes a folder through the API, in a team or of the person's own, and returns its id. */
export async function storeFolder(
  request: APIRequestContext,
  name: string,
  teamId?: string,
): Promise<string> {
  const path = teamId === undefined ? "/api/folders" : `/api/teams/${teamId}/folders`;
  const made = await request.post(path, { data: { name } });
  expect(made.status()).toBe(201);
  return ((await made.json()) as { id: string }).id;
}

/** Puts a diagram into a folder of its place through the API. */
export async function putInFolder(
  request: APIRequestContext,
  diagramId: string,
  folderId: string,
): Promise<void> {
  const put = await request.put(`/api/diagrams/${diagramId}/folder`, {
    data: { folder_id: folderId },
  });
  expect(put.status()).toBe(204);
}

/**
 * Stores `count` diagrams named "Diagram 001" up to the count (zero padded, so Name order is plain
 * order), about ten at a time, each with a thumbnail when asked. Returns their ids in that order.
 */
export async function seedDiagrams(
  request: APIRequestContext,
  count: number,
  { withThumbnails }: { withThumbnails: boolean },
): Promise<string[]> {
  const diagramIds: string[] = [];
  const batchSize = 10;
  for (let batchStart = 0; batchStart < count; batchStart += batchSize) {
    const batchNumbers = Array.from(
      { length: Math.min(batchSize, count - batchStart) },
      (_, offset) => batchStart + offset + 1,
    );
    const batchIds = await Promise.all(
      batchNumbers.map(async (diagramNumber) => {
        const diagramId = await storeDiagram(request, {
          name: `Diagram ${String(diagramNumber).padStart(3, "0")}`,
        });
        if (withThumbnails) {
          const uploaded = await request.put(`/api/diagrams/${diagramId}/thumbnail?revision=1`, {
            data: tinyWebpImage,
            headers: { "Content-Type": "image/webp" },
          });
          expect(uploaded.status()).toBe(204);
        }
        return diagramId;
      }),
    );
    diagramIds.push(...batchIds);
  }
  return diagramIds;
}

/** Counts the page's `GET /api/diagrams` list requests from now on. */
export function countListRequests(page: Page): () => number {
  let listRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/api/diagrams") {
      listRequests += 1;
    }
  });
  return () => listRequests;
}

export const cardGrid = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

export const cardOf = (page: Page, diagramId: string) =>
  page.locator(`[data-dashboard-diagram="${diagramId}"]`);

export async function expectCardNames(page: Page, diagramNames: string[]): Promise<void> {
  await expect(cardGrid(page).locator("[data-diagram-name]")).toHaveText(diagramNames, {
    useInnerText: true,
  });
}

/** Back to the dashboard the way a user goes, through the top bar logo (PG-08.9). */
export async function goBackThroughTheLogo(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

export async function openCardMenu(page: Page, diagramId: string): Promise<void> {
  const card = cardOf(page, diagramId);
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
}
