// The folder endpoints' client on a fake `fetch` (DM-02).
import { expect, test } from "vitest";

import { personalPlace, placeOfTeam } from "#lib/storage/account-place.ts";

import { FoldersClient, type FolderPlace } from "./folders-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };
const personal = personalPlace as FolderPlace;
const shop = placeOfTeam("shop") as FolderPlace;

function clientAnswering(answer: () => Response) {
  const sent: string[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push([init?.method, String(path), init?.body].filter(Boolean).join(" "));
    return answer();
  }) as typeof fetch;
  return { client: new FoldersClient(messages, fetchFunction), sent };
}

test("DM-02.5 the folders of each place are read from its own address", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json([{ id: "one", name: "Billing", diagram_count: 3, has_other_diagrams: true }]),
  );
  const folders = [{ id: "one", name: "Billing", hasOtherDiagrams: true }];
  expect(await client.listFolders(personal)).toEqual(folders);
  expect(await client.listFolders(shop)).toEqual(folders);
  expect(sent).toEqual(["GET /api/folders", "GET /api/teams/shop/folders"]);
});

test("DM-02.5 an answer that is no list is not understood", async () => {
  const { client } = clientAnswering(() => Response.json({}));
  await expect(client.listFolders(personal)).rejects.toThrow("Not understood.");
});

test("DM-02.1 making and renaming send the name, and answer the name the server keeps", async () => {
  const { client, sent } = clientAnswering(() => Response.json({ id: "one", name: "Billing" }));
  expect(await client.createFolder(shop, " Billing ")).toEqual({
    id: "one",
    name: "Billing",
    hasOtherDiagrams: false,
  });
  expect(await client.renameFolder(personal, "one", " Billing ")).toBe("Billing");
  expect(sent).toEqual([
    'POST /api/teams/shop/folders {"name":" Billing "}',
    'PATCH /api/folders/one {"name":" Billing "}',
  ]);
});

test("DM-02.3 DM-02.6 deleting, and putting a diagram in and out of a folder, need no answer", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.deleteFolder(shop, "one");
  await client.putDiagramInFolder("orders", "one");
  await client.putDiagramInFolder("orders", null);
  expect(sent).toEqual([
    "DELETE /api/teams/shop/folders/one",
    'PUT /api/diagrams/orders/folder {"folder_id":"one"}',
    'PUT /api/diagrams/orders/folder {"folder_id":null}',
  ]);
});
