// The live messages' types against the shared examples (`fixtures/live-messages.json`), which the
// server reads and writes the same way
// (`crates/dbtablesketch-server/src/features/live/messages.rs`). The type check holds the examples
// here to the types, and the test holds them to the file.
import { describe, expect, test } from "vitest";

import examples from "../fixtures/live-messages.json";
import type { LiveEditorMessage, LiveServerMessage } from "./index";

const batchId = (number: number) => `0193b8a0-0000-7000-8000-0000000000b${number}`;
const objectId = (number: number) => `0193b8a0-0000-7000-8000-0000000000a${number}`;
const userId = (number: number) => `0193b8a0-0000-7000-8000-0000000000d${number}`;
const connectionId = "0193b8a0-0000-7000-8000-0000000000c1";

const fromEditor: LiveEditorMessage[] = [
  { type: "join", revision: 4, app_version: "0.3.0" },
  {
    type: "batch",
    batch_id: batchId(1),
    base_revision: 4,
    created_ids: [],
    operations: [{ op: "diagram.update", set: { name: "Shop" } }],
  },
  {
    type: "batch",
    batch_id: batchId(2),
    base_revision: 4,
    code_changes: [{ from: 0, to: 0, insert: "Table tags {\n  id int\n}\n" }],
    own_waiting: [{ batch_id: batchId(1), code_changes: null }],
    created_objects: [{ id: objectId(1), kind: "table", name: "tags" }],
  },
  {
    type: "batch",
    batch_id: batchId(3),
    base_revision: 6,
    code_changes: [{ from: 0, to: 24, insert: "" }],
    own_waiting: [],
    created_objects: [],
    reverts: { mode: "fields", changes: [] },
  },
  {
    type: "presence",
    cursor: { x: 12.5, y: -40 },
    selection: [objectId(1)],
    code_selection: { from: 3, to: 9 },
    code_revision: 4,
    view: { x: 0, y: 0, width: 1280, height: 720 },
  },
  {
    type: "presence",
    cursor: null,
    selection: [],
    code_selection: null,
    code_revision: null,
    view: null,
  },
];

const fromServer: LiveServerMessage[] = [
  {
    type: "joined",
    revision: 4,
    access: "edit",
    connection_id: connectionId,
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    people: [
      {
        connection_id: connectionId,
        user_id: userId(1),
        name: "Ada Lovelace",
        access: "edit",
        is_guest: false,
        cursor: null,
        selection: [],
        code_selection: null,
        code_revision: null,
        view: null,
      },
    ],
  },
  { type: "reload_needed" },
  { type: "reload_needed", app_version: "0.3.1" },
  {
    type: "batch",
    revision: 5,
    batch_id: batchId(1),
    connection_id: connectionId,
    user_id: userId(1),
    user_name: "Ada Lovelace",
    operations: [{ op: "diagram.update", set: { name: "Shop" } }],
    code_changes: null,
    is_code_written_again: false,
    created_ids: [],
    updated_at: "2026-12-28T09:30:00.000Z",
    replaced: [
      { user_id: userId(2), id: objectId(0), field: "name" },
      { user_id: null, id: objectId(1), field: "cell", row: 2, column_id: objectId(2) },
      { user_id: userId(2), id: objectId(3), field: null },
    ],
  },
  {
    type: "batch",
    revision: 6,
    batch_id: batchId(2),
    connection_id: null,
    user_id: null,
    user_name: null,
    schema_change: { name: "Shop" },
    code_changes: [{ from: 0, to: 0, insert: "// The shop\n" }],
    is_code_written_again: true,
    created_ids: [],
    updated_at: "2026-12-28T09:30:01.000Z",
    replaced: [],
  },
  {
    type: "refused",
    batch_id: batchId(3),
    code: "code_conflict",
    message: "Somebody else changed this text",
    details: { user_id: userId(2) },
  },
  { type: "refused", batch_id: batchId(4), code: "not_found", message: "The table is gone" },
  { type: "access", access: "view" },
  {
    type: "presence",
    people: [
      {
        connection_id: "0193b8a0-0000-7000-8000-0000000000c2",
        user_id: userId(2),
        name: "Grace Hopper",
        access: "comment",
        is_guest: true,
        cursor: { x: 12.5, y: -40.5 },
        selection: [objectId(1)],
        code_selection: { from: 3, to: 9 },
        code_revision: 4,
        view: { x: 0.5, y: 0.5, width: 1280.5, height: 720.5 },
      },
    ],
    left: ["0193b8a0-0000-7000-8000-0000000000c3"],
  },
];

describe("the messages of a live connection", () => {
  test("each message of the editor is as the server reads it", () => {
    expect(fromEditor).toEqual(examples.from_editor);
  });

  test("each message of the server is as it writes it", () => {
    expect(fromServer).toEqual(examples.from_server);
  });
});
