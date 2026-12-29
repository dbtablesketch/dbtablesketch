// A link with changes (PG-04.3, 09-core-interface.md, Editing), whose whole diagram is in
// fixtures/link-patch/, and the review of a patch for a diagram that has objects (D30, Tools). Here
// only what the requests promise around them.
import type { Operation } from "../../src/index";
import { expect } from "../conformance-session";
import {
  blogDiagramWithGroupAndNote,
  decodeDocument,
  encodeDocument,
  sameJson,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const label = "Open a link";

export const patchChecks: ConformanceCheck[] = [
  {
    name: "PG-04.3 patch.apply gives a link's objects new ids and places them as one undo step, and a failing operation names its index",
    requires: ["patch.apply"],
    covers: { requests: ["patch.apply"], errors: ["not_found", "invalid_request"] },
    async run(session) {
      await session.call("new", { name: "Link", dialect: "mysql" });
      const failed = await session.refuse(
        "patch.apply",
        {
          label,
          ops: [
            { op: "table.add", table: { id: "users", name: "users" } },
            { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } },
          ],
        },
        "not_found",
      );
      expect(failed.details?.op_index === 1, `the failure is ${JSON.stringify(failed)}`);
      expect((await session.document()).schema.tables.length === 0, "a failed link added a table");

      await session.call("patch.apply", {
        label,
        ops: [
          { op: "table.add", table: { id: "users", name: "users" }, position: { x: 480, y: 240 } },
          { op: "table.add", table: { id: "posts", name: "posts" } },
          { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } },
        ],
      });
      const { schema, layout } = await session.document();
      const [users, posts] = schema.tables;
      expect(users !== undefined && posts !== undefined, "the link's tables are missing");
      expect(users.id !== "users" && posts.id !== "posts", "a table kept the link's id");
      expect(posts.columns[0]?.name === "title", "the column did not find its table");
      const placed = layout.tables[users.id];
      expect(placed?.x === 480 && placed.y === 240, "the table with a position moved");
      const laidOut = layout.tables[posts.id];
      expect(laidOut !== undefined && laidOut.x > 480, "the other table is not beside it");

      await session.refuse("patch.apply", { label, ops: [] }, "invalid_request");
      await session.call("undo", {});
      expect((await session.document()).schema.tables.length === 0, "undo left a table");
    },
  },
  {
    name: "AI-08.1 patch.review tries a patch on a copy of the open diagram, places and lists what it does, and its operations give the same again",
    requires: ["patch.review"],
    covers: { requests: ["patch.review"], errors: ["not_found", "invalid_request"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithGroupAndNote()) });
      const before = await session.document();
      const answer = await session.call("patch.review", {
        ops: [
          { op: "table.add", table: { id: "tags", name: "tags" } },
          { op: "column.add", table_id: "tags", column: { id: "label", name: "label" } },
          { op: "table.update", id: "t-users", set: { name: "accounts" } },
        ],
        gives_ids: true,
        snap_step: 20,
      });
      expect(sameJson(await session.document(), before), "a review changed the open diagram");

      const [addedTable, addedColumn] = answer.added;
      expect(
        answer.added.length === 2 && addedTable?.name === "tags" && addedColumn?.name === "label",
        `added is ${JSON.stringify(answer.added)}`,
      );
      expect(addedTable!.id !== "tags", "the new table kept the writer's id");
      expect(
        answer.changed.length === 1 && answer.changed[0]?.id === "t-users",
        `changed is ${JSON.stringify(answer.changed)}`,
      );
      expect(answer.removed.length === 0, `removed is ${JSON.stringify(answer.removed)}`);

      const reviewed = decodeDocument(answer.bytes);
      const place = reviewed.layout.tables[addedTable!.id];
      expect(place !== undefined && place.x > 600, `the new table is at ${JSON.stringify(place)}`);
      expect(
        sameJson(reviewed.layout.tables["t-posts"], before.layout.tables["t-posts"]),
        "a table that was there moved",
      );

      const again = await session.call("patch.review", { ops: answer.ops, snap_step: 20 });
      expect(
        sameJson(decodeDocument(again.bytes), reviewed),
        "the operations gave another diagram",
      );
      expect(sameJson(again.ops, answer.ops), "the operations changed when they ran again");

      const failed = await session.refuse(
        "patch.review",
        {
          ops: [
            { op: "table.delete", id: "t-users" },
            { op: "table.update", id: "t-users", set: { name: "accounts" } },
          ],
        },
        "not_found",
      );
      expect(
        failed.details?.op_index === 1 && failed.message.includes("users "),
        `the failure is ${JSON.stringify(failed)}`,
      );
      await session.refuse(
        "patch.review",
        { ops: [{ op: "diagram.update", set: { name: "Other" } }] },
        "invalid_request",
      );
    },
  },
  {
    name: "AI-08.3 patch.apply with a review's digest gives the diagram the review showed as one undo step, and nothing once the changes are others",
    requires: ["patch.apply", "patch.review"],
    covers: {
      requests: ["patch.apply", "patch.review"],
      errors: ["conflict", "invalid_request"],
    },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithGroupAndNote()) });
      const before = await session.document();
      const { ops, digest, bytes } = await session.call("patch.review", {
        ops: [
          { op: "table.add", table: { id: "tags", name: "tags" } },
          { op: "table.update", id: "t-users", set: { name: "accounts" } },
        ],
        gives_ids: true,
        snap_step: 20,
      });
      const reviewed = decodeDocument(bytes);
      const applyLabel = "Apply changes";
      await session.call("patch.apply", { label: applyLabel, ops, digest, snap_step: 20 });
      const applied = await session.document();
      expect(
        sameJson(applied.schema, reviewed.schema) && sameJson(applied.layout, reviewed.layout),
        "the diagram is not the one the review showed",
      );
      await session.call("undo", {});
      const undone = await session.document();
      expect(
        sameJson(undone.schema, before.schema) && sameJson(undone.layout, before.layout),
        "one undo did not take everything back",
      );

      await session.call("apply", {
        label: "Rename",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { name: "people" } }],
      });
      const renamed = await session.document();
      await session.refuse("patch.apply", { label: applyLabel, ops, digest }, "conflict");
      const notDigest = 7 as unknown as string;
      await session.refuse(
        "patch.apply",
        { label: applyLabel, ops, digest: notDigest },
        "invalid_request",
      );
      expect(sameJson(await session.document(), renamed), "refused changes were made");
    },
  },
  {
    name: "PR-03.5 patch.review lists named schemas, looks, issues and what was edited since, and its digest is the same in every core",
    requires: ["patch.review"],
    covers: { requests: ["patch.review"], errors: ["invalid_request"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithGroupAndNote()) });
      const ops = [
        { op: "schema.add", schema: { id: "sales", name: "sales" } },
        { op: "table.update", id: "t-users", set: { name: "accounts", color: "#22c55e" } },
        {
          op: "column.update",
          id: "c-users-email",
          set: { type: { name: "varchar", params: [320], array_dims: 0 } },
        },
        { op: "layout.move", moves: [{ id: "t-users", x: 40, y: 80 }] },
      ] satisfies Operation[];
      const first = await session.call("patch.review", { ops });
      expect(
        sameJson(first.schemas.added, [{ kind: "schema", id: "sales", name: "sales" }]),
        `the added schemas are ${JSON.stringify(first.schemas.added)}`,
      );
      expect(
        sameJson(
          first.layout_changes.map(({ id, change }) => [id, change]),
          [
            ["t-users", "position"],
            ["t-users", "color"],
          ],
        ),
        `the layout changes are ${JSON.stringify(first.layout_changes)}`,
      );
      expect(
        first.new_issues.errors.length === 0 && first.solved_issues.errors.length === 0,
        "a rename made or solved an error",
      );
      // SHA-256 of the text that 09-core-interface.md describes, worked out outside the core.
      expect(
        first.digest === "89c184c84452836d61b148dfea01080f7e6aeb11eb10e948a551e60dae612a57",
        `the digest is ${first.digest}`,
      );

      const { added, changed, removed, schemas } = first;
      const first_changes = { added, changed, removed, schemas };
      const same = await session.call("patch.review", { ops, first_changes });
      expect(same.edited_since.length === 0, "something was edited in between");
      await session.call("apply", {
        label: "Rename",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { name: "people" } }],
      });
      const later = await session.call("patch.review", { ops, first_changes });
      expect(
        sameJson(later.edited_since, [
          {
            kind: "table",
            id: "t-users",
            name: "people",
            changes: [{ field: "name", before: "users", now: "people" }],
          },
        ]),
        `edited since is ${JSON.stringify(later.edited_since)}`,
      );
      expect(later.digest !== first.digest, "the digest does not follow the old values");
      const notLists = "none" as unknown as typeof first_changes;
      await session.refuse("patch.review", { ops, first_changes: notLists }, "invalid_request");
    },
  },
];
