// Why something chosen on a card did not work (TM-03.6).
import { expect, test } from "vitest";

import { StorageError } from "#lib/storage/storage-adapter.ts";

import { describeCardProblem } from "./describe-card-problem.ts";

test("TM-03.6 a card says that access has ended or was lowered", () => {
  expect(describeCardProblem(new StorageError("not_found", "No diagram has this id."))).toContain(
    "You no longer have access to this diagram",
  );
  expect(
    describeCardProblem(new StorageError("failed", "Too low.", { serverCode: "forbidden" })),
  ).toContain("Your access to this diagram has changed");
});

test("another failure keeps its own words", () => {
  const offline = describeCardProblem(new StorageError("offline", "No answer."));
  expect(offline).toContain("Could not reach the server");
  expect(describeCardProblem(new StorageError("failed", "Busy."))).not.toContain("access");
});
