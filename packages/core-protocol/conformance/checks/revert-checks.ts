// Taking changes back that others may have changed since (RT-05.2, 09-core-interface.md, Live
// editing: Undo). The rules for each kind of change are tested in the Rust core.
import { blogDiagram, encodeDocument, sameJson, withoutMeta } from "../documents";
import { expect } from "../conformance-session";
import type { ConformanceCheck } from "./conformance-check";

export const revertChecks: ConformanceCheck[] = [
  {
    name: "RT-05.2 changes.revert puts back the fields that still have the value of the change, and undo and redo take the revert as one step",
    requires: ["open", "serialize", "apply", "undo", "redo", "op:changes.revert"],
    covers: { operations: ["changes.revert"], errors: ["conflict"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const before = await session.document();
      const [table] = before.schema.tables;
      expect(table !== undefined, "the blog has a table");
      const change = { kind: "table", id: table.id };
      const comment = { ...change, field: "comment", before: "Reverted", after: table.comment };
      const name = { ...change, field: "name", before: "older", after: "not its name" };
      const revert = (mode: "fields" | "whole") => ({
        label: "Undo",
        merge_key: null,
        ops: [{ op: "changes.revert" as const, changes: [comment, name], mode }],
      });
      const failure = await session.refuse("apply", revert("whole"), "conflict");
      expect(failure.details?.id === table.id, `the failure is ${JSON.stringify(failure)}`);
      const unchanged = await session.document();
      expect(sameJson(withoutMeta(unchanged), withoutMeta(before)), "a refused revert changed it");

      await session.call("apply", revert("fields"));
      const reverted = await session.document();
      const expected = structuredClone(before);
      expected.schema.tables[0]!.comment = "Reverted";
      expect(
        sameJson(withoutMeta(reverted), withoutMeta(expected)),
        "not only the comment went back",
      );
      await session.call("undo", {});
      const undone = await session.document();
      expect(sameJson(withoutMeta(undone), withoutMeta(before)), "undo did not take it back");
      await session.call("redo", {});
      const redone = await session.document();
      expect(sameJson(withoutMeta(redone), withoutMeta(expected)), "redo did not make it again");
    },
  },
];
