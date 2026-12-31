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
const adaAvatarId = "5f0c2a9be1d4473f8a6b0c9d2e7f1a34";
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
    place: "canvas",
    is_presenting: true,
    following: userId(2),
  },
  {
    type: "presence",
    cursor: null,
    selection: [],
    code_selection: null,
    code_revision: null,
    view: null,
    place: "docs",
    is_presenting: false,
    following: null,
  },
  {
    type: "drawing",
    at: 1200.5,
    steps: [
      { kind: "sharing", is_on: true },
      {
        kind: "put_stroke",
        stroke: {
          id: "stroke-1",
          tool: "pen",
          color: "red",
          width: 4,
          points: [{ x: 1.5, y: 2 }],
        },
        before: null,
      },
      {
        kind: "put_stroke",
        stroke: {
          id: "stroke-2",
          tool: "text",
          color: "blue",
          width: 24,
          points: [{ x: 0, y: -8 }],
          text: "<b>Here</b>",
        },
        before: "stroke-1",
      },
      { kind: "add_points", id: "stroke-1", points: [{ x: 3, y: 4 }] },
      { kind: "move_stroke", id: "stroke-1", x: 10, y: -0.5 },
      { kind: "remove_strokes", ids: ["stroke-2"] },
      {
        kind: "laser",
        laser: { x: 5, y: 6, color: "ink", size: "thick", at: 1190 },
        way: [{ x: 4, y: 6, at: 1160 }],
      },
      { kind: "laser", laser: null },
      { kind: "sharing", is_on: false },
    ],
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
        avatar_id: adaAvatarId,
        access: "edit",
        is_guest: false,
        cursor: null,
        selection: [],
        code_selection: null,
        code_revision: null,
        view: null,
        place: "canvas",
        is_presenting: false,
        following: null,
      },
    ],
    discussion_count: 12,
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
        avatar_id: null,
        access: "comment",
        is_guest: true,
        cursor: { x: 12.5, y: -40.5 },
        selection: [objectId(1)],
        code_selection: { from: 3, to: 9 },
        code_revision: 4,
        view: { x: 0.5, y: 0.5, width: 1280.5, height: 720.5 },
        place: "canvas",
        is_presenting: true,
        following: userId(1),
      },
    ],
    left: ["0193b8a0-0000-7000-8000-0000000000c3"],
  },
  {
    type: "drawings",
    is_first: true,
    people: [
      {
        connection_id: "0193b8a0-0000-7000-8000-0000000000c2",
        at: 1200.5,
        steps: [
          { kind: "remove_strokes", ids: ["stroke-1"] },
          {
            kind: "put_stroke",
            stroke: {
              id: "stroke-2",
              tool: "pen",
              color: "red",
              width: 4.5,
              points: [{ x: 1.5, y: 2.5 }],
            },
            before: "stroke-3",
          },
          {
            kind: "put_stroke",
            stroke: {
              id: "stroke-4",
              tool: "text",
              color: "red",
              width: 4.5,
              points: [{ x: 1.5, y: 2.5 }],
              text: "<b>Here</b>",
            },
            before: null,
          },
          { kind: "move_stroke", id: "stroke-3", x: 10.5, y: -0.5 },
          { kind: "add_points", id: "stroke-3", points: [{ x: 3.5, y: 4.5 }] },
          {
            kind: "laser",
            laser: { x: 5.5, y: 6.5, color: "ink", size: "thick", at: 1190.5 },
            way: [{ x: 5.25, y: 6.25, at: 1160.5 }],
          },
        ],
      },
    ],
    left: ["0193b8a0-0000-7000-8000-0000000000c3"],
  },
  { type: "drawing_refused", code: "too_many_strokes", stroke_ids: ["stroke-9"] },
  {
    type: "discussion",
    discussion_count: 13,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    user_name: "Ada Lovelace",
    kind: "thread_started",
    thread: {
      id: "0193b8a0-0000-7000-8000-0000000000e1",
      anchor: { kind: "table", id: "0193b8a0-0000-7000-8000-0000000000a1" },
      last_anchor_name: null,
      status: "open",
      started_by: {
        id: "0193b8a0-0000-7000-8000-0000000000d1",
        name: "Ada Lovelace",
        avatar_id: adaAvatarId,
      },
      started_at: "2026-12-28T09:30:00Z",
      resolved_by: null,
      resolved_at: null,
      messages: [
        {
          id: "0193b8a0-0000-7000-8000-0000000000f1",
          number: 1,
          author: {
            id: "0193b8a0-0000-7000-8000-0000000000d1",
            name: "Ada Lovelace",
            avatar_id: adaAvatarId,
          },
          text: "Is this complete?",
          created_at: "2026-12-28T09:30:00Z",
          edited_at: null,
          mentions: [],
        },
      ],
    },
  },
  {
    type: "discussion",
    discussion_count: 14,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d2",
    user_name: "Grace Hopper",
    kind: "message_added",
    message: {
      id: "0193b8a0-0000-7000-8000-0000000000f2",
      number: 2,
      author: { id: "0193b8a0-0000-7000-8000-0000000000d2", name: "Grace Hopper", avatar_id: null },
      text: "Not yet.",
      created_at: "2026-12-28T09:30:00Z",
      edited_at: null,
      mentions: [],
    },
  },
  {
    type: "discussion",
    discussion_count: 15,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d2",
    user_name: "Grace Hopper",
    kind: "message_changed",
    message: {
      id: "0193b8a0-0000-7000-8000-0000000000f2",
      number: 2,
      author: { id: "0193b8a0-0000-7000-8000-0000000000d2", name: "Grace Hopper", avatar_id: null },
      text: "Yes. @{0193b8a0-0000-7000-8000-0000000000d1}",
      created_at: "2026-12-28T09:30:00Z",
      edited_at: "2026-12-28T09:31:00Z",
      mentions: [
        {
          id: "0193b8a0-0000-7000-8000-0000000000d1",
          name: "Ada Lovelace",
          avatar_id: adaAvatarId,
        },
      ],
    },
  },
  {
    type: "discussion",
    discussion_count: 16,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    user_name: "Ada Lovelace",
    kind: "message_deleted",
    message_id: "0193b8a0-0000-7000-8000-0000000000f1",
    message: {
      id: "0193b8a0-0000-7000-8000-0000000000f1",
      number: 1,
      author: {
        id: "0193b8a0-0000-7000-8000-0000000000d1",
        name: "Ada Lovelace",
        avatar_id: adaAvatarId,
      },
      text: null,
      created_at: "2026-12-28T09:30:00Z",
      edited_at: null,
      mentions: [],
    },
  },
  {
    type: "discussion",
    discussion_count: 17,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d2",
    user_name: "Grace Hopper",
    kind: "status_changed",
    thread: {
      id: "0193b8a0-0000-7000-8000-0000000000e1",
      anchor: { kind: "table", id: "0193b8a0-0000-7000-8000-0000000000a1" },
      last_anchor_name: null,
      status: "resolved",
      started_by: {
        id: "0193b8a0-0000-7000-8000-0000000000d1",
        name: "Ada Lovelace",
        avatar_id: adaAvatarId,
      },
      started_at: "2026-12-28T09:30:00Z",
      resolved_by: {
        id: "0193b8a0-0000-7000-8000-0000000000d2",
        name: "Grace Hopper",
        avatar_id: null,
      },
      resolved_at: "2026-12-28T09:31:00Z",
    },
  },
  {
    type: "discussion",
    discussion_count: 18,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    user_name: "Ada Lovelace",
    kind: "anchor_changed",
    thread: {
      id: "0193b8a0-0000-7000-8000-0000000000e1",
      anchor: { kind: "diagram" },
      last_anchor_name: null,
      status: "resolved",
      started_by: {
        id: "0193b8a0-0000-7000-8000-0000000000d1",
        name: "Ada Lovelace",
        avatar_id: adaAvatarId,
      },
      started_at: "2026-12-28T09:30:00Z",
      resolved_by: {
        id: "0193b8a0-0000-7000-8000-0000000000d2",
        name: "Grace Hopper",
        avatar_id: null,
      },
      resolved_at: "2026-12-28T09:31:00Z",
    },
  },
  {
    type: "discussion",
    discussion_count: 19,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    user_name: "Ada Lovelace",
    kind: "message_deleted",
    message_id: "0193b8a0-0000-7000-8000-0000000000f3",
    message: null,
  },
  {
    type: "discussion",
    discussion_count: 20,
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    user_id: "0193b8a0-0000-7000-8000-0000000000d1",
    user_name: "Ada Lovelace",
    kind: "thread_deleted",
  },
  { type: "discussion_count", discussion_count: 24 },
  {
    type: "discussion_read",
    thread_id: "0193b8a0-0000-7000-8000-0000000000e1",
    last_read_number: 2,
  },
  { type: "discussion_read", thread_id: null, last_read_number: null },
  {
    type: "proposal",
    proposal_id: "0193b8a0-0000-7000-8000-000000000091",
    change: "sent",
    user_name: "Grace Hopper",
    open_count: 2,
  },
  {
    type: "proposal",
    proposal_id: "0193b8a0-0000-7000-8000-000000000091",
    change: "declined",
    user_name: "Ada Lovelace",
    open_count: 1,
  },
  {
    type: "proposal",
    proposal_id: "0193b8a0-0000-7000-8000-000000000091",
    change: "reopened",
    user_name: "Ada Lovelace",
    open_count: 2,
  },
  {
    type: "proposal",
    proposal_id: "0193b8a0-0000-7000-8000-000000000091",
    change: "applied",
    user_name: "Ada Lovelace",
    open_count: 1,
  },
  {
    type: "proposal",
    proposal_id: "0193b8a0-0000-7000-8000-000000000091",
    change: "deleted",
    user_name: "Grace Hopper",
    open_count: 1,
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
