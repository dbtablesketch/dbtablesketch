// The review of a merge (PG-19, 09-core-interface.md, Tools). The cases with their whole answers are in
// fixtures/merge/; here only what the request promises around them.
import { expect } from "../conformance-session";
import { blogDiagram, blogDiagramFromNewerVersion, encodeDocument, sameJson } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const mergeChecks: ConformanceCheck[] = [
  {
    name: "PG-19.3 merge.review counts what the open diagram would take, lists what needs a choice and changes nothing",
    requires: ["open", "open:dbtablesketch", "merge.review"],
    covers: { requests: ["merge.review"] },
    async run(session) {
      const [mine, other] = [blogDiagram(), blogDiagram()];
      mine.schema.tables[0]!.name = "people";
      other.schema.tables[0]!.name = "accounts";
      other.schema.tables[1]!.comment = "What people write";
      await session.call("open", { bytes: encodeDocument(mine) });
      const { revision } = await session.call("stats", {});
      session.clearMessages();
      const answer = await session.call("merge.review", {
        base: encodeDocument(blogDiagram()),
        other: encodeDocument(other),
      });
      const expected = {
        merged: 1,
        conflicts: [
          {
            key: "table t-users name",
            kind: "table",
            id: "t-users",
            name: "people",
            table_name: null,
            field: "name",
            row: null,
            before: "users",
            mine: "people",
            other: "accounts",
            deleted_by: null,
            rule: null,
            also: [],
          },
        ],
        other_text_changed: false,
      };
      expect(sameJson(answer, expected), `the review is ${JSON.stringify(answer)}`);
      expect(session.messages.length === 1, "merge.review announced an event");
      const document = await session.document();
      expect(document.schema.tables[0]?.name === "people", "merge.review changed the document");
      expect(
        (await session.call("stats", {})).revision === revision,
        "merge.review changed the revision",
      );
    },
  },
  {
    name: "PG-19.8 merge.review refuses another diagram, a newer app's file, one it cannot read and a locked one, each with its reason",
    requires: ["open", "open:dbtablesketch", "merge.review"],
    covers: { requests: ["merge.review"], errors: ["merge_refused"] },
    async run(session) {
      const base = blogDiagram();
      await session.call("open", { bytes: encodeDocument(base) });
      const refused = {
        other_diagram: encodeDocument({ ...base, id: "d-shop" }),
        newer_format: encodeDocument(blogDiagramFromNewerVersion()),
        unreadable: new TextEncoder().encode("not a diagram").buffer as ArrayBuffer,
        other_is_locked: encodeDocument({
          ...base,
          settings: { ...base.settings, locked: true },
        }),
      };
      for (const [reason, other] of Object.entries(refused)) {
        const failure = await session.refuse(
          "merge.review",
          { base: encodeDocument(base), other },
          "merge_refused",
        );
        expect(failure.details?.reason === reason, `${reason} is told as ${failure.message}`);
      }
    },
  },
  {
    name: "PG-19.5 merge.apply takes the chosen sides as one step, and its undo gives my diagram back",
    requires: ["open", "open:dbtablesketch", "merge.review", "merge.apply", "undo"],
    covers: { requests: ["merge.apply"] },
    async run(session) {
      const [mine, other] = [blogDiagram(), blogDiagram()];
      mine.schema.tables[0]!.name = "people";
      other.schema.tables[0]!.name = "accounts";
      other.schema.tables[1]!.comment = "What people write";
      await session.call("open", { bytes: encodeDocument(mine) });
      // A request takes its buffers along to the worker, so each gets its own.
      const files = () => ({ base: encodeDocument(blogDiagram()), other: encodeDocument(other) });
      const label = "Merge changes from blog.dbts.json";
      await session.refuse("merge.apply", { ...files(), choices: {}, label }, "invalid_request");
      const untouched = await session.document();
      expect(untouched.schema.tables[1]?.comment === "", "a refused merge changed the document");

      const choices = { "table t-users name": "other" } as const;
      await session.call("merge.apply", { ...files(), choices, label });
      const merged = await session.document();
      expect(merged.schema.tables[0]?.name === "accounts", "the chosen side was not taken");
      expect(
        merged.schema.tables[1]?.comment === "What people write",
        "a change without a question was not taken",
      );
      await session.call("undo", {});
      const undone = await session.document();
      expect(sameJson(undone.schema, mine.schema), "the undo did not give my diagram back");
    },
  },
];
