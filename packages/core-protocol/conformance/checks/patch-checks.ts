// A link with changes (PG-04.3, 09-core-interface.md, Editing), whose whole diagram is in
// fixtures/link-patch/, and the review of a patch for a diagram that has objects (D30, Tools). Here
// only what the requests promise around them.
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
];
