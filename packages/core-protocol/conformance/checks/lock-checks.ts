// A locked diagram (DM-12): it refuses every change but the one that unlocks it, and locking is no
// undo step. The Rust core's tests go through every operation.
import type { Operation } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson, withoutMeta } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const batch = (...ops: Operation[]) => ({ label: "Change", merge_key: null, ops });
const renameUsers: Operation = { op: "table.update", id: "t-users", set: { name: "people" } };

export const lockChecks: ConformanceCheck[] = [
  {
    name: "DM-12.4 diagram.lock locks and unlocks without an undo step, and undo and redo work again after unlocking",
    requires: ["open", "serialize", "apply", "undo", "redo", "diagram.summary", "op:diagram.lock"],
    covers: { operations: ["diagram.lock"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const before = await session.document();
      await session.call("apply", batch(renameUsers));
      const renamed = await session.document();
      session.clearMessages();
      await session.call("apply", batch({ op: "diagram.lock", locked: true }));
      const [history] = session.events("history");
      expect(history?.undo_label === "Change", `history is ${JSON.stringify(history)}`);
      const [dirty] = session.events("dirty");
      expect(dirty?.dirty === true, "locking is nothing to save");
      const locked = await session.document();
      expect(locked.settings.locked, "the document is not locked");
      const summary = await session.call("diagram.summary", {});
      expect(summary.locked, "the summary does not say so");

      session.clearMessages();
      await session.call("apply", batch({ op: "diagram.lock", locked: true }));
      expect(session.events("changed").length === 0, "locking it again changed something");

      await session.call("apply", batch({ op: "diagram.lock", locked: false }));
      await session.call("undo", {});
      const undone = await session.document();
      expect(sameJson(withoutMeta(undone), withoutMeta(before)), "undo did not take the step back");
      await session.call("redo", {});
      const redone = await session.document();
      expect(sameJson(withoutMeta(redone), withoutMeta(renamed)), "redo did not make it again");
    },
  },
  {
    name: "DM-12.2 a locked diagram refuses every change with locked and stays as it is; reading and saving go on",
    requires: [
      "open",
      "serialize",
      "apply",
      "undo",
      "redo",
      "layout.auto",
      "validate",
      "op:diagram.lock",
    ],
    covers: { errors: ["locked"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.call("apply", batch(renameUsers));
      await session.call("apply", batch(renameUsers));
      await session.call("undo", {});
      await session.call("apply", batch({ op: "diagram.lock", locked: true }));
      const before = await session.document();
      const failure = await session.refuse("apply", batch(renameUsers), "locked");
      expect(failure.message === "This diagram is locked.", `the message is ${failure.message}`);
      const unlockAndRename = batch({ op: "diagram.lock", locked: false }, renameUsers);
      await session.refuse("apply", unlockAndRename, "locked");
      await session.refuse("undo", {}, "locked");
      await session.refuse("redo", {}, "locked");
      await session.refuse("layout.auto", { scope: "all", label: "Reset" }, "locked");
      await session.call("validate", {});
      expect(sameJson(await session.document(), before), "a refused change changed it");
    },
  },
  {
    name: "DM-12.4 a batch may lock what it changed, and a document that takes the place of another is unlocked",
    requires: [
      "open",
      "serialize",
      "apply",
      "undo",
      "redo",
      "op:diagram.lock",
      "op:document.replace",
    ],
    covers: { operations: ["diagram.lock"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.call("apply", batch(renameUsers, { op: "diagram.lock", locked: true }));
      const locked = await session.document();
      expect(locked.settings.locked, "the batch did not lock it");
      expect(locked.schema.tables[0]?.name === "people", "the batch did not rename the table");
      await session.call("apply", batch({ op: "diagram.lock", locked: false }));
      for (const request of ["undo", "redo"] as const) {
        await session.call(request, {});
        expect(!(await session.document()).settings.locked, `${request} locked it`);
      }
      await session.call("apply", batch({ op: "document.replace", json: JSON.stringify(locked) }));
      expect(!(await session.document()).settings.locked, "the other document came locked");
    },
  },
];
