import { expect, test } from "bun:test";
import { contractFile, contractProblem, writeCommand } from "./schema-patch-contract";

const contractText = '{\n"title":"DBTableSketch schema patch",\n"type":"object"\n}\n';

test("AL-03.1 a contract equal to a fresh one passes", () => {
  expect(contractProblem(contractText, contractText)).toBeNull();
});

test("AL-03.1 a changed contract fails with the first line that differs and the command", () => {
  const problem = contractProblem(contractText.replace("object", "array"), contractText);
  expect(problem).toContain(contractFile);
  expect(problem).toContain("line 3");
  expect(problem).toContain(writeCommand);
});

test("AL-03.1 a cut off and a missing contract fail", () => {
  expect(contractProblem(contractText.trimEnd(), contractText)).toContain("line 5");
  expect(contractProblem(null, contractText)).toContain("is missing");
});
